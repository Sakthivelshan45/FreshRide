# Butterfly Fresh Ride 🦋

**Premium Disposable Travel Bedding Kit — E-Commerce Platform**

> *Your Comfort On The Go*

A complete, production-ready e-commerce website for Butterfly Fresh Ride disposable travel bedding kits. Built with Next.js 16 App Router, Supabase, Razorpay, Framer Motion, and React Three Fiber.

---

## Quick Start

```bash
# 1. Install dependencies
npm install --legacy-peer-deps

# 2. Set up environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase & Razorpay keys

# 3. Set up the database
# Run supabase/migrations/001_initial.sql through 005_harden_razorpay_orders.sql in order

# 4. Run dev server
npm run dev
# Opens at http://localhost:3001 (or 3000 if free)
```

---

## Environment Variables

Edit `.env.local`:

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Dashboard → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard → Settings → API |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_KEY_ID` | Same as above (server-side) |
| `RAZORPAY_KEY_SECRET` | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay Dashboard → Settings → Webhooks |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Settings → API (server-side only) |
| `NEXT_PUBLIC_SITE_URL` | Site origin (for example `http://localhost:3000` locally) |
| `RESEND_API_KEY` | Resend Dashboard → API Keys (server-side only; required to send B2B quotes) |
| `RESEND_FROM_EMAIL` | Sender address on a domain verified in Resend |

### Supabase authentication redirects

In Supabase Authentication → URL Configuration, set the production Site URL and allow the exact `/auth/confirm` callback URLs for each environment. Password recovery uses `/auth/confirm?next=%2Faccount%2Fupdate-password`; email confirmation uses `/auth/confirm`. Add the localhost origins you use (port `3000` or `3001`) and the production origin, including `www` if it is served separately. Also ensure Supabase has email delivery configured for the password reset template.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 App Router |
| Database | Supabase (PostgreSQL + Auth + Storage) |
| Payments | Razorpay (online + COD) |
| Styling | Vanilla CSS (custom design system) |
| Animations | Framer Motion |
| 3D Hero | React Three Fiber + Three.js |
| State | Zustand (cart persistence) |
| Forms | React Hook Form + Zod |
| Icons | Lucide React |
| Fonts | Google Fonts (Inter + Playfair Display) |

---

## Pages

### Customer-Facing
| Route | Description |
|---|---|
| `/` | Homepage with all sections |
| `/shop` | Product listing with sort |
| `/product/fresh-ride-kit` | Product detail with gallery & variant selector |
| `/cart` | Cart with coupon support |
| `/checkout` | Checkout with Razorpay & COD |
| `/order-success` | Successful payment confirmation |
| `/order-failed` | Failed or dismissed payment |
| `/orders/[id]` | Order confirmation |
| `/account` | Account dashboard |
| `/account/login` | Login |
| `/account/register` | Registration |
| `/account/orders` | Order history |
| `/business` | B2B wholesale page |
| `/contact` | Contact page |

### Admin
| Route | Description |
|---|---|
| `/admin` | Dashboard |
| `/admin/sales-map` | Live paid-order map by Indian state and city |
| `/admin/products` | Product management |
| `/admin/orders` | Order management |
| `/admin/enquiries` | B2B enquiry inbox |

---

## Database Setup

For a new database, run migrations `001_initial.sql` through
`005_harden_razorpay_orders.sql` in order in the Supabase SQL Editor. For an
existing database that has already applied migration 004, apply migration 005.
The Razorpay order routes use the service-role key for writes; browser clients
can read only their own orders and order items.

### Live Sales Map

Apply `supabase/migrations/033_admin_sales_map.sql` after the existing
migrations. It creates the admin-only `pincode_geo` table, a minimal sales-map
view, and private Realtime broadcasts containing only order IDs when orders
become paid or leave the paid, non-cancelled, non-refunded set. The existing
schema stores payment state in `orders.status` (renamed from `payment_status`
by migration 005); B2B/B2C is derived from the order's business name or GSTIN.

Seed postal locations once after setting `NEXT_PUBLIC_SUPABASE_URL` and
`SUPABASE_SERVICE_ROLE_KEY` in `.env.local`:

```bash
npm run seed:pincode-geo
```

The script downloads GeoNames' open India postal-code archive and upserts
pincode, city, district, state, and approximate coordinates. GeoNames data is
provided under CC BY 3.0; map boundaries are from India Map Hub under CC BY 4.0,
based on DataMeet India and Natural Earth.

To test a live update locally, open `/admin/sales-map` as an active admin and
change a non-cancelled test order from `created` to `paid` in the local
development database. For example:

```sql
UPDATE public.orders
SET status = 'paid'
WHERE id = '<test-order-uuid>'
  AND status = 'created'
  AND fulfillment_status NOT IN ('cancelled', 'refunded');
```

The private Realtime event should add the order to the map and live feed. Use
only a local/test order for this check. The development-only **Demo data**
toggle adds sample cities in the browser without writing to Supabase.

To record cash collected for a COD order, apply
`supabase/migrations/034_admin_mark_cod_paid.sql`. In **Admin → Orders**, expand
an unpaid COD order and choose **Mark paid** only after cash has been collected.
The action is admin-authorized, rejects cancelled/refunded and non-COD orders,
updates the order and activity log atomically, and broadcasts the paid status
to the sales map.

### Razorpay Webhook

Configure the webhook URL as `https://<your-domain>/api/razorpay/webhook` and
subscribe to `payment.captured` and `payment.failed`. Set the webhook's secret
as `RAZORPAY_WEBHOOK_SECRET` in `.env.local` and Vercel.

### Make a User Admin

```sql
UPDATE profiles SET is_admin = true WHERE id = 'your-user-uuid';
```

---

## Brand Colors

| Token | Hex | Usage |
|---|---|---|
| Deep Forest Green | `#1A4731` | Primary, buttons |
| Sage Green | `#4A7C59` | Secondary text |
| Gold Accent | `#C8A96E` | Highlights, CTAs |
| Dark Navy | `#17232D` | Headlines |
| Light Background | `#F5F7F4` | Page background |

---

## Coupon Codes (Seed Data)

| Code | Type | Value | Min Order |
|---|---|---|---|
| `FRESH10` | Percent | 10% off | ₹500 |
| `WELCOME` | Fixed | ₹50 off | ₹300 |

---

*Built for Butterfly Groups.*
