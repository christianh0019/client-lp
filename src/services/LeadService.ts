
import type { ClientConfig } from '../config/clients';
import { getAttribution } from './attribution';
import { SMS_CONSENT_RECORD } from '../components/SmsConsent';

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
        // Homestead's text message consent box. Undefined on pages without it.
        smsConsent?: boolean;
    };
    sales_note: string;
    project: any; // Keeping loose to allow flexibility, or import BudgetBreakdown type
}

const HOMESTEAD_GHL_URL = 'https://services.leadconnectorhq.com/hooks/cG3cesDKIajoyQPNPYZK/webhook-trigger/61e5d2ad-bff6-4dda-afe3-89b988885e8a';

export class LeadService {
    /**
     * Submits lead data. Homestead leads go to BluBuilder (through this site's
     * own /api/lead function) and to GoHighLevel, alongside each other, and
     * neither send blocks the other. Other clients keep their configured
     * webhook.
     */
    static async submitLead(client: ClientConfig, payload: LeadPayload): Promise<boolean> {
        if (client.id === 'homestead' || client.name.toLowerCase().includes('homestead')) {
            const results = await Promise.allSettled([
                LeadService.sendToBluBuilder(payload),
                LeadService.postJson(HOMESTEAD_GHL_URL, { ...payload, ...getAttribution() }),
            ]);
            // The lead landed if at least one system accepted it.
            return results.some(r => r.status === 'fulfilled' && r.value === true);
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

    private static async postJson(url: string, body: unknown): Promise<boolean> {
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                keepalive: true,
            });
            return response.ok;
        } catch (error) {
            console.error(`LeadService: POST to ${url} failed`, error);
            return false;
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
            // BluBuilder reads sms_consent as "yes" or "no".
            ...(payload.contact.smsConsent === undefined ? {} : {
                sms_consent: payload.contact.smsConsent ? 'yes' : 'no',
                ...(payload.contact.smsConsent ? { sms_consent_text: SMS_CONSENT_RECORD } : {}),
            }),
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
