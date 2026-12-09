import { z } from 'zod'
import { INDIAN_STATES } from '@/lib/gst/indian-states'

export const checkoutSchema = z.object({
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Please enter a valid email address').max(254),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit mobile number'),
  addressLine1: z.string().trim().min(5, 'Please enter your full address').max(200),
  addressLine2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2, 'Please enter your city').max(100),
  state: z.string().trim().min(2, 'Please select your state').max(100),
  pincode: z.string().regex(/^[1-9]\d{5}$/, 'Please enter a valid 6-digit PIN code'),
  notes: z.string().trim().max(500).optional(),
  buyerBusinessName: z.string().trim().max(120).optional(),
  buyerGstin: z.string().trim().toUpperCase().regex(/^(?:[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, 'Enter a valid 15-character GSTIN').optional(),
  paymentMethod: z.enum(['razorpay', 'cod']),
})

export type CheckoutFormData = z.infer<typeof checkoutSchema>

export const razorpayCreateOrderSchema = z.object({
  items: z
    .array(
      z.object({
        variant_id: z.string().uuid(),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1)
    .max(100)
    .superRefine((items, context) => {
      const variantIds = new Set<string>()
      for (const [index, item] of items.entries()) {
        if (variantIds.has(item.variant_id)) {
          context.addIssue({
            code: 'custom',
            message: 'A product variant may only appear once.',
            path: [index, 'variant_id'],
          })
        }
        variantIds.add(item.variant_id)
      }
    }),
  customer: checkoutSchema.omit({ paymentMethod: true }),
  couponCode: z.string().trim().min(1).max(50).optional(),
})

export const cashOnDeliveryOrderSchema = z.object({
  formData: checkoutSchema.extend({ paymentMethod: z.literal('cod') }),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1)
    .max(100)
    .superRefine((items, context) => {
      const variantIds = new Set<string>()
      for (const [index, item] of items.entries()) {
        if (variantIds.has(item.variantId)) {
          context.addIssue({
            code: 'custom',
            message: 'A product variant may only appear once.',
            path: [index, 'variantId'],
          })
        }
        variantIds.add(item.variantId)
      }
    }),
  couponCode: z.string().trim().min(1).max(50).optional(),
})

export const razorpayVerifySchema = z.object({
  orderId: z.string().uuid(),
  razorpayOrderId: z.string().min(1).max(100),
  razorpayPaymentId: z.string().min(1).max(100),
  razorpaySignature: z.string().regex(/^[a-f\d]{64}$/i),
})

const productContentText = (max: number) => z.string().trim().min(1).max(max)

export const productContentSchema = z.object({
  highlights: z.array(z.object({
    title: productContentText(80),
    description: productContentText(240),
    icon: z.string().trim().max(32).optional(),
  }).strict()).max(6).optional(),
  kit_contents: z.array(z.object({
    name: productContentText(80),
    description: productContentText(240),
    size: z.string().trim().max(80).optional(),
    material: z.string().trim().max(80).optional(),
  }).strict()).max(8).optional(),
  how_to_use: z.array(z.object({
    title: productContentText(80),
    description: productContentText(240),
  }).strict()).max(4).optional(),
  specifications: z.array(z.object({
    label: productContentText(80),
    value: productContentText(240),
  }).strict()).max(20).optional(),
  audiences: z.array(z.object({
    title: productContentText(80),
    description: productContentText(240),
  }).strict()).max(8).optional(),
  comparison: z.array(z.object({
    factor: productContentText(80),
    fresh_ride: productContentText(240),
    other_bedding: productContentText(240),
  }).strict()).max(10).optional(),
  faqs: z.array(z.object({
    question: productContentText(180),
    answer: productContentText(1000),
  }).strict()).max(8).optional(),
}).strict()

export type ProductContent = z.infer<typeof productContentSchema>

export const servicePincodeSchema = z.object({
  pincode: z.string().regex(/^\d{6}$/, 'Pincode must contain exactly six digits.'),
  min_days: z.number().int().min(1).max(60),
  max_days: z.number().int().min(1).max(60),
  active: z.boolean(),
}).strict().refine((value) => value.max_days >= value.min_days, {
  message: 'Maximum delivery days must be greater than or equal to minimum delivery days.',
  path: ['max_days'],
})

export const servicePincodeLookupSchema = z.object({
  pincode: z.string().regex(/^[0-9]{6}$/, 'Pincode must contain exactly six digits.'),
}).strict()

export const adminProductSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: z.string().trim().min(1).max(200).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  short_description: z.string().max(500),
  description: z.string().max(10000),
  category: z.string().max(100),
  feature_tags: z.array(z.string().trim().min(1).max(100)).max(50),
  product_content: productContentSchema.nullable().optional(),
  is_active: z.boolean(),
  price: z.number().finite().min(0).max(99999999.99),
  cost_price: z.number().finite().min(0).max(99999999.99).nullable().optional(),
  compare_price: z.number().finite().min(0).max(99999999.99).nullable(),
  stock: z.number().int().min(0).max(2147483647),
  low_stock_threshold: z.number().int().min(0).max(2147483647),
  hsn_code: z.string().trim().max(20).nullable().default(null),
  gst_rate_percent: z.number().finite().min(0).max(100).multipleOf(0.01).nullable().default(null),
  image_url: z.string().trim().max(2048).optional().default(''),
  images: z.array(z.object({
    id: z.string().uuid().optional(),
    url: z.string().trim().min(1).max(2048),
    alt: z.string().trim().max(500).nullable().optional(),
  })).max(10).optional(),
})

const nullableBusinessText = (max: number) =>
  z.string().trim().max(max).nullable()

export const gstSettingsSchema = z.object({
  legal_business_name: nullableBusinessText(200),
  trade_name: nullableBusinessText(200),
  gstin: z.string().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/).nullable(),
  pan: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/).nullable(),
  registered_address: nullableBusinessText(1000),
  state_code: z.string().regex(/^[0-9]{2}$/).nullable(),
  state_name: nullableBusinessText(100),
  phone: nullableBusinessText(30),
  email: z.string().email().max(254).nullable(),
  logo_path: nullableBusinessText(500),
  bank_details: z.object({
    account_holder: nullableBusinessText(200),
    account_number: nullableBusinessText(50),
    ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/).nullable(),
    bank_name: nullableBusinessText(200),
    branch: nullableBusinessText(200),
  }),
  invoice_prefix: z.string().trim().min(1).max(3).regex(/^[A-Za-z0-9]+$/),
  credit_note_prefix: z.string().trim().min(1).max(3).regex(/^[A-Za-z0-9]+$/),
  terms: nullableBusinessText(5000),
  notes: nullableBusinessText(5000),
  authorised_signatory_name: nullableBusinessText(200),
  product_prices_include_gst: z.boolean(),
  shipping_gst_rate_percent: z.number().finite().min(0).max(100).multipleOf(0.01).nullable(),
  shipping_prices_include_gst: z.boolean(),
  shipping_hsn_code: nullableBusinessText(20),
}).strict().superRefine((settings, context) => {
  if (
    settings.state_code &&
    !INDIAN_STATES.some((state) => state.code === settings.state_code && state.name === settings.state_name)
  ) {
    context.addIssue({ code: 'custom', message: 'Select a valid Indian state.', path: ['state_code'] })
  }
  if (settings.gstin && settings.state_code && settings.gstin.slice(0, 2) !== settings.state_code) {
    context.addIssue({ code: 'custom', message: 'GSTIN state code must match the registered state.', path: ['gstin'] })
  }
})

export type GSTSettingsInput = z.infer<typeof gstSettingsSchema>

export const contactPageContentSchema = z.object({
  eyebrow: z.string().trim().min(1).max(80),
  headline: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(500),
  contactEyebrow: z.string().trim().min(1).max(80),
  contactTitle: z.string().trim().min(1).max(120),
  phoneLabel: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(5).max(40),
  emailLabel: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
  addressEyebrow: z.string().trim().min(1).max(80),
  addressTitle: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(1000),
  directionsLabel: z.string().trim().min(1).max(80),
  businessEyebrow: z.string().trim().min(1).max(80),
  businessTitle: z.string().trim().min(1).max(120),
  businessDescription: z.string().trim().min(1).max(500),
  businessButtonLabel: z.string().trim().min(1).max(120),
})

export type ContactPageContent = z.infer<typeof contactPageContentSchema>

export const adminFaqSchema = z.object({
  question: z.string().trim().min(1).max(300),
  answer: z.string().trim().min(1).max(5000),
  sort_order: z.number().int().min(0).max(10000),
  is_active: z.boolean(),
}).strict()

export const adminTestimonialSchema = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.string().trim().max(160).nullable(),
  content: z.string().trim().min(1).max(3000),
  rating: z.number().int().min(1).max(5),
  is_active: z.boolean(),
  is_demo: z.boolean(),
}).strict()

export const businessEnquirySchema = z.object({
  companyName: z.string().min(2, 'Company name is required'),
  contactPerson: z.string().min(2, 'Contact person name is required'),
  email: z.string().email('Please enter a valid email address'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit mobile number'),
  businessType: z.string().min(1, 'Please select your business type'),
  quantity: z.string().min(1, 'Please specify required quantity'),
  location: z.string().min(3, 'Please enter delivery location'),
  requirements: z.string().optional(),
})

export type BusinessEnquiryFormData = z.infer<typeof businessEnquirySchema>

export const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

export type LoginFormData = z.infer<typeof loginSchema>

export const registerSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit mobile number'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
})

export type RegisterFormData = z.infer<typeof registerSchema>
