CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read contact page settings" ON public.site_settings;
CREATE POLICY "Public can read contact page settings"
  ON public.site_settings FOR SELECT
  USING (key = 'contact_page');

DROP POLICY IF EXISTS "Admins can manage site settings" ON public.site_settings;
CREATE POLICY "Admins can manage site settings"
  ON public.site_settings FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_admin IS TRUE
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_admin IS TRUE
  ));

DROP POLICY IF EXISTS "Admins can read hidden FAQs" ON public.faqs;
DROP POLICY IF EXISTS "Admins can manage FAQs" ON public.faqs;
CREATE POLICY "Admins can manage FAQs"
  ON public.faqs FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_admin IS TRUE
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_admin IS TRUE
  ));

DROP POLICY IF EXISTS "Admins can read hidden testimonials" ON public.testimonials;
DROP POLICY IF EXISTS "Admins can manage testimonials" ON public.testimonials;
CREATE POLICY "Admins can manage testimonials"
  ON public.testimonials FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_admin IS TRUE
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid() AND profiles.is_admin IS TRUE
  ));

INSERT INTO public.site_settings (key, value)
VALUES (
  'contact_page',
  '{"eyebrow":"Contact Us","headline":"Let''s talk about your next journey.","description":"Questions about Fresh Ride or need help choosing the right kit? Our team is happy to help.","contactEyebrow":"We''re here to help","contactTitle":"Reach us directly","phoneLabel":"Call our team","phone":"+91 62359 58246","emailLabel":"Email us","email":"info@butterflygroups.com","addressEyebrow":"Find us","addressTitle":"Visit our office","address":"P2/11, Dakshas Vhridha Apartment, Marudhamalai Rd, IOB Colony, Coimbatore, Tamil Nadu – 641046","directionsLabel":"Get directions","businessEyebrow":"For businesses","businessTitle":"Looking for bulk orders?","businessDescription":"Tell us about your business and requirements. We''ll help you find the right supply option.","businessButtonLabel":"Submit a business enquiry"}'
)
ON CONFLICT (key) DO NOTHING;
