import type { Metadata } from 'next'
import CookieSettingsLink from '@/components/cookies/CookieSettingsLink'
import PolicyLayout, { type PolicySection } from '@/components/policies/PolicyLayout'
import { business } from '@/src/config/business'

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description: `Learn how ${business.brandName} uses cookies, local storage and similar technologies.`,
}

const sections: PolicySection[] = [
  {
    id: 'what-cookies-are',
    title: 'What cookies are',
    content: (
      <p>Cookies are small text files placed on a browser or device. Similar technologies include browser local storage and session storage. They help websites remember settings, maintain secure sessions and support features you request.</p>
    ),
  },
  {
    id: 'how-we-use-cookies',
    title: 'How we use cookies on this site',
    content: (
      <p>We use necessary technologies for authentication and checkout, preference storage for the shopping cart and consent records, and optional technologies only after you have allowed them. We do not currently load analytics or marketing scripts.</p>
    ),
  },
  {
    id: 'categories',
    title: 'Cookie categories',
    content: (
      <ul>
        <li><strong>Necessary:</strong> Required for the site to function securely, including authentication and payment checkout.</li>
        <li><strong>Preferences:</strong> Remember choices and shopping details such as the cart and applied coupon.</li>
        <li><strong>Analytics:</strong> Help measure and understand website use. No analytics provider is currently installed.</li>
        <li><strong>Marketing:</strong> Support advertising or remarketing. No marketing or pixel provider is currently installed.</li>
      </ul>
    ),
  },
  {
    id: 'cookies-used',
    title: 'Cookies and browser storage used',
    content: (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="border-b border-silver bg-light-bg">
              <th className="p-3">Name / storage key</th>
              <th className="p-3">Provider</th>
              <th className="p-3">Purpose</th>
              <th className="p-3">Duration</th>
              <th className="p-3">Category</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-silver">
              <td className="p-3 font-mono text-xs">butterfly_cookie_consent</td>
              <td className="p-3">First-party cookie and localStorage</td>
              <td className="p-3">Stores the consent choices and policy version.</td>
              <td className="p-3">1 year</td>
              <td className="p-3">Necessary</td>
            </tr>
            <tr className="border-b border-silver">
              <td className="p-3 font-mono text-xs">butterfly-cart</td>
              <td className="p-3">First-party localStorage</td>
              <td className="p-3">Remembers cart items, coupon code and coupon discount.</td>
              <td className="p-3">Until cleared or changed by the user</td>
              <td className="p-3">Preferences</td>
            </tr>
            <tr className="border-b border-silver">
              <td className="p-3 font-mono text-xs">sb-akjxkgceymywzlvqahfn-auth-token*</td>
              <td className="p-3">Supabase (third party)</td>
              <td className="p-3">Maintains authenticated sessions and refreshes sign-in state.</td>
              <td className="p-3">Session-related; retained or removed according to Supabase sign-in and refresh settings</td>
              <td className="p-3">Necessary</td>
            </tr>
            <tr>
              <td className="p-3 font-mono text-xs">Razorpay-managed cookies</td>
              <td className="p-3">Razorpay (third party)</td>
              <td className="p-3">Secure payment checkout and fraud prevention during Razorpay checkout.</td>
              <td className="p-3">As set by Razorpay</td>
              <td className="p-3">Necessary</td>
            </tr>
          </tbody>
        </table>
      </div>
    ),
  },
  {
    id: 'third-parties',
    title: 'Third-party cookies',
    content: (
      <>
        <p><strong>Supabase:</strong> provides authentication and data services. See <a href="https://supabase.com/privacy" target="_blank" rel="noopener noreferrer">Supabase&apos;s Privacy Policy</a>.</p>
        <p><strong>Razorpay:</strong> processes payments at checkout. Razorpay may set or access provider-managed cookies while the checkout is active. See <a href="https://razorpay.com/privacy/" target="_blank" rel="noopener noreferrer">Razorpay&apos;s Privacy Policy</a>.</p>
        <p>No Google Analytics, advertising pixel, Hotjar, Mixpanel or other analytics/marketing script is configured in the current site code.</p>
      </>
    ),
  },
  {
    id: 'manage-cookies',
    title: 'Manage or withdraw consent',
    content: (
      <>
        <p>Use the button below to reopen the cookie banner and change your preferences at any time. You can also use the “Cookie Settings” link in the footer.</p>
        <CookieSettingsLink className="mt-2 inline-flex min-h-12 items-center justify-center rounded-full bg-[#1A4731] px-6 text-sm font-bold text-white hover:bg-[#123722] focus:outline-none focus-visible:ring-4 focus-visible:ring-gold-accent/60" />
        <p className="mt-5">You can also control cookies in your browser: block or delete cookies in browser privacy settings, clear site data for this website, or use private browsing. Steps differ by browser. Blocking necessary cookies may prevent sign-in or checkout from working.</p>
      </>
    ),
  },
  {
    id: 'compliance',
    title: 'Privacy law and compliance',
    content: (
      <p>We apply these choices consistently with the Digital Personal Data Protection Act, 2023 and other applicable Indian law. International visitors in the European Economic Area or UK should also be aware of GDPR/ePrivacy requirements; optional cookies are disabled unless consent is given. Applicable local rights will be honoured.</p>
    ),
  },
  {
    id: 'updates',
    title: 'Last updated and contact',
    content: (
      <p>Last updated: 3 December 2026. For questions, contact <a href={`mailto:${business.supportEmail}`}>{business.supportEmail}</a>.</p>
    ),
  },
]

export default function CookiePolicyPage() {
  return (
    <PolicyLayout
      title="Cookie Policy"
      intro={`This policy explains the cookies and similar browser storage used by ${business.brandName}.`}
      sections={sections}
    />
  )
}
