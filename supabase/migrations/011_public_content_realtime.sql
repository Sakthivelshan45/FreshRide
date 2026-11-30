CREATE OR REPLACE FUNCTION public.broadcast_site_content_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM realtime.send(
    payload => jsonb_build_object('table', TG_TABLE_NAME),
    event => 'content_changed',
    topic => 'public:site-content',
    private => FALSE
  );
  RETURN NULL;
END;
$function$;

ALTER FUNCTION public.broadcast_site_content_change() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.broadcast_site_content_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS broadcast_public_faq_changes ON public.faqs;
CREATE TRIGGER broadcast_public_faq_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.faqs
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_site_content_change();

DROP TRIGGER IF EXISTS broadcast_public_testimonial_changes ON public.testimonials;
CREATE TRIGGER broadcast_public_testimonial_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.testimonials
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_site_content_change();

DROP TRIGGER IF EXISTS broadcast_public_contact_settings_changes ON public.site_settings;
CREATE TRIGGER broadcast_public_contact_settings_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.site_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_site_content_change();
