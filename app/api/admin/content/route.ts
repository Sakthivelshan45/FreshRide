import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import {
  adminFaqSchema,
  adminTestimonialSchema,
  contactPageContentSchema,
} from '@/lib/validations/schemas'

const createSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('faq'), data: adminFaqSchema }),
  z.object({ type: z.literal('testimonial'), data: adminTestimonialSchema }),
])

const updateSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('contact'), data: contactPageContentSchema }),
  z.object({ type: z.literal('faq'), id: z.string().uuid(), data: adminFaqSchema }),
  z.object({ type: z.literal('testimonial'), id: z.string().uuid(), data: adminTestimonialSchema }),
])

const deleteSchema = z.object({
  type: z.enum(['faq', 'testimonial']),
  id: z.string().uuid(),
}).strict()

async function getAdminClient() {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()

  if (userError) {
    console.error('Content editor authentication check failed:', userError)
    return { response: NextResponse.json({ error: 'Could not verify admin access.' }, { status: 500 }) }
  }
  if (!user) {
    return { response: NextResponse.json({ error: 'Unauthorized.' }, { status: 401 }) }
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('is_admin, is_active')
    .eq('id', user.id)
    .single()

  if (profileError) {
    console.error('Content editor admin check failed:', profileError)
    return { response: NextResponse.json({ error: 'Could not verify admin access.' }, { status: 500 }) }
  }
  if (!profile?.is_admin || !profile.is_active) {
    return { response: NextResponse.json({ error: 'Forbidden.' }, { status: 403 }) }
  }

  return { admin: supabase, activityAdmin: createAdminClient(), actorId: user.id }
}

async function readJson(request: Request) {
  try {
    return { data: await request.json() as unknown }
  } catch {
    return { response: NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }) }
  }
}

export async function POST(request: Request) {
  const access = await getAdminClient()
  if ('response' in access) return access.response

  const body = await readJson(request)
  if ('response' in body) return body.response
  const parsed = createSchema.safeParse(body.data)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid content data.', details: parsed.error.flatten().fieldErrors }, { status: 400 })
  }

  const result = parsed.data.type === 'faq'
    ? await access.admin.from('faqs').insert(parsed.data.data).select('*').single()
    : await access.admin.from('testimonials').insert(parsed.data.data).select('*').single()

  if (result.error) {
    console.error('Content creation failed:', result.error)
    return NextResponse.json({ error: 'Could not create content.' }, { status: 500 })
  }

  const { error: activityError } = await access.activityAdmin.from('admin_activity_log').insert({
    actor_id: access.actorId,
    action: 'created',
    entity_type: 'site_content',
    entity_id: result.data.id,
    details: {
      content_type: parsed.data.type,
      fields: Object.keys(parsed.data.data),
    },
  })
  if (activityError) {
    console.error('Content creation activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Content created, but its activity could not be recorded.' }, { status: 500 })
  }

  revalidatePath('/')
  return NextResponse.json({ success: true, item: result.data })
}

export async function PATCH(request: Request) {
  const access = await getAdminClient()
  if ('response' in access) return access.response

  const body = await readJson(request)
  if ('response' in body) return body.response
  const parsed = updateSchema.safeParse(body.data)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid content data.', details: parsed.error.flatten().fieldErrors }, { status: 400 })
  }

  if (parsed.data.type === 'contact') {
    const { error } = await access.admin
      .from('site_settings')
      .upsert({
        key: 'contact_page',
        value: JSON.stringify(parsed.data.data),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' })

    if (error) {
      console.error('Contact page settings update failed:', error)
      return NextResponse.json({ error: 'Could not save contact page settings. Apply the latest Supabase migration and try again.' }, { status: 500 })
    }

    const { error: activityError } = await access.activityAdmin.from('admin_activity_log').insert({
      actor_id: access.actorId,
      action: 'updated',
      entity_type: 'site_content',
      entity_id: 'contact_page',
      details: {
        content_type: 'contact_page',
        fields: Object.keys(parsed.data.data),
      },
    })
    if (activityError) {
      console.error('Contact page activity log insert failed:', activityError)
      return NextResponse.json({ error: 'Contact page saved, but its activity could not be recorded.' }, { status: 500 })
    }

    revalidatePath('/contact')
    return NextResponse.json({ success: true })
  }

  const result = parsed.data.type === 'faq'
    ? await access.admin.from('faqs')
      .update(parsed.data.data)
      .eq('id', parsed.data.id)
      .select('*')
      .single()
    : await access.admin.from('testimonials')
      .update(parsed.data.data)
      .eq('id', parsed.data.id)
      .select('*')
      .single()

  if (result.error) {
    console.error('Content update failed:', result.error)
    return NextResponse.json({ error: 'Could not update content.' }, { status: 500 })
  }

  const { error: activityError } = await access.activityAdmin.from('admin_activity_log').insert({
    actor_id: access.actorId,
    action: 'updated',
    entity_type: 'site_content',
    entity_id: parsed.data.id,
    details: {
      content_type: parsed.data.type,
      fields: Object.keys(parsed.data.data),
    },
  })
  if (activityError) {
    console.error('Content update activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Content updated, but its activity could not be recorded.' }, { status: 500 })
  }

  revalidatePath('/')
  return NextResponse.json({ success: true, item: result.data })
}

export async function DELETE(request: Request) {
  const access = await getAdminClient()
  if ('response' in access) return access.response

  const body = await readJson(request)
  if ('response' in body) return body.response
  const parsed = deleteSchema.safeParse(body.data)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid content selection.' }, { status: 400 })
  }

  const result = parsed.data.type === 'faq'
    ? await access.admin.from('faqs').delete().eq('id', parsed.data.id)
    : await access.admin.from('testimonials').delete().eq('id', parsed.data.id)
  const { error } = result
  if (error) {
    console.error('Content deletion failed:', error)
    return NextResponse.json({ error: 'Could not delete content.' }, { status: 500 })
  }

  const { error: activityError } = await access.activityAdmin.from('admin_activity_log').insert({
    actor_id: access.actorId,
    action: 'deleted',
    entity_type: 'site_content',
    entity_id: parsed.data.id,
    details: { content_type: parsed.data.type },
  })
  if (activityError) {
    console.error('Content deletion activity log insert failed:', activityError)
    return NextResponse.json({ error: 'Content deleted, but its activity could not be recorded.' }, { status: 500 })
  }

  revalidatePath('/')
  return NextResponse.json({ success: true })
}
