import React from 'react';

// The text message consent box BluBuilder asked for on every Homestead form
// that sends it a lead. Unchecked by default and never required: carriers
// reject a registration where texting is a condition of submitting a form,
// and the wording itself says consent is not a condition of purchase.
//
// The wording is BluBuilder's, word for word, and it names Homestead, so it
// only shows on Homestead's pages. Don't edit it without sending the new
// version to BluBuilder, because the carriers review it.

export const SMS_CONSENT_TEXT =
    'I agree to receive text messages from Homestead Home Builders about my inquiry and project at the number provided. Message frequency varies. Message and data rates may apply. Reply STOP to opt out, HELP for help. Consent is not a condition of purchase.';

// What the visitor saw, links included, kept on the lead as a record.
export const SMS_CONSENT_RECORD = `${SMS_CONSENT_TEXT} Privacy Policy | Terms`;

// Homestead's policy pages live on its own site.
const PRIVACY_URL = 'https://template-website-roan.vercel.app/privacy-policy';
const TERMS_URL = 'https://template-website-roan.vercel.app/terms';

interface Props {
    id: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    className?: string;
}

export const SmsConsent: React.FC<Props> = ({ id, checked, onChange, className = '' }) => (
    <div className={`flex items-start gap-3 text-left ${className}`}>
        <input
            id={id}
            name="sms_consent"
            type="checkbox"
            value="yes"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 cursor-pointer rounded border-zinc-300 accent-slate-900"
        />
        <p className="text-xs leading-relaxed text-zinc-500">
            <label htmlFor={id} className="cursor-pointer">{SMS_CONSENT_TEXT}</label>{' '}
            <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-zinc-900">Privacy Policy</a>
            {' | '}
            <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-zinc-900">Terms</a>
        </p>
    </div>
);
