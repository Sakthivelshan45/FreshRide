import type { ContactPageContent } from '@/lib/validations/schemas'
import { contactPageContentSchema } from '@/lib/validations/schemas'

export const defaultContactPageContent: ContactPageContent = {
  eyebrow: 'Contact Us',
  headline: "Let's talk about your next journey.",
  description: 'Questions about Fresh Ride or need help choosing the right kit? Our team is happy to help.',
  contactEyebrow: "We're here to help",
  contactTitle: 'Reach us directly',
  phoneLabel: 'Call our team',
  phone: '+91 62359 58246',
  emailLabel: 'Email us',
  email: 'info@butterflygroups.com',
  addressEyebrow: 'Find us',
  addressTitle: 'Visit our office',
  address: 'P2/11, Dakshas Vhridha Apartment, Marudhamalai Rd, IOB Colony, Coimbatore, Tamil Nadu – 641046',
  directionsLabel: 'Get directions',
  businessEyebrow: 'For businesses',
  businessTitle: 'Looking for bulk orders?',
  businessDescription: "Tell us about your business and requirements. We'll help you find the right supply option.",
  businessButtonLabel: 'Submit a business enquiry',
}

export function parseContactPageContent(value: string | null | undefined): ContactPageContent {
  if (!value) return defaultContactPageContent

  try {
    const parsed = contactPageContentSchema.safeParse(JSON.parse(value))
    return parsed.success ? parsed.data : defaultContactPageContent
  } catch {
    return defaultContactPageContent
  }
}
