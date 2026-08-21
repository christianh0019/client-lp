
import type { ClientConfig } from '../config/clients';
import { getAttribution } from './attribution';

export interface LeadPayload {
    client: string;
    source: string;
    timestamp: string;
    is_qualified: boolean;
    quality_tier: 'Qualified' | 'NurtureOnly';
    contact: {
        name: string;
        email: string;
        phone: string;
        agreedToTerms: boolean;
    };
    sales_note: string;
    project: any; // Keeping loose to allow flexibility, or import BudgetBreakdown type
}

export class LeadService {
    /**
     * Submits lead data. Homestead leads go straight to BluBuilder through this
     * site's own /api/lead function (no GoHighLevel). Other clients keep their
     * configured webhook.
     */
    static async submitLead(client: ClientConfig, payload: LeadPayload): Promise<boolean> {
        if (client.id === 'homestead' || client.name.toLowerCase().includes('homestead')) {
            return LeadService.sendToBluBuilder(payload);
        }

        const url = client.webhookUrl;
        if (!url) {
            console.warn("LeadService: No Webhook URL configured for client", client.name);
            return false;
        }

        try {
            console.log("LeadService: Submitting lead DIRECTLY (No Proxy)...", { client: client.name, url });

            // Direct Browser Submission
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errorText = await response.text();
                console.error(`LeadService: Direct Submission Failed [${response.status}]`, errorText);
                throw new Error(`Webhook responded with ${response.status}: ${errorText}`);
            }

            const contentType = response.headers.get("content-type");
            let data;
            if (contentType && contentType.indexOf("application/json") !== -1) {
                data = await response.json();
            } else {
                data = await response.text();
            }

            console.log("LeadService: Direct Submission Successful", data);
            return true;

        } catch (error: any) {
            console.error("LeadService: Direct Submission Network/CORS Error", error);
            throw error;
        }
    }

    /**
     * Flattens the lead into the shape BluBuilder accepts and posts it to
     * /api/lead, which adds the API key server-side and forwards it.
     */
    private static async sendToBluBuilder(payload: LeadPayload): Promise<boolean> {
        const email = (payload.contact.email || '').trim().toLowerCase();
        const [firstName, ...restName] = (payload.contact.name || '').trim().split(/\s+/);

        const flat: Record<string, unknown> = {
            // BluBuilder dedupes on contact_id. Email is the one stable id we
            // have across the calculator and the application form, so the same
            // person updates one lead instead of creating several.
            ...(email ? { contact_id: email } : {}),
            first_name: firstName || undefined,
            last_name: restName.length ? restName.join(' ') : undefined,
            email: payload.contact.email,
            phone: payload.contact.phone,
            source: payload.source,
            notes: payload.sales_note,
            value: payload.project?.totalBudget ?? undefined,
            is_qualified: payload.is_qualified,
            quality_tier: payload.quality_tier,
            city: payload.project?.city || undefined,
            ...getAttribution(),
        };

        try {
            const response = await fetch('/api/lead', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(flat),
                keepalive: true,
            });

            if (!response.ok) {
                const errorText = await response.text();
                console.error(`LeadService: BluBuilder Submission Failed [${response.status}]`, errorText);
                return false;
            }

            console.log("LeadService: BluBuilder Submission Successful");
            return true;
        } catch (error) {
            console.error("LeadService: BluBuilder Submission Network Error", error);
            return false;
        }
    }
}
