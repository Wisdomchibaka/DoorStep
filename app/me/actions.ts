'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function updateProfileAction(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth?next=/me')

  const fullName = String(formData.get('full_name') || '').trim().slice(0, 80)
  const phone = String(formData.get('phone') || '').trim().slice(0, 30)
  const defaultCampusId = String(formData.get('default_campus_id') || '').trim() || null

  if (!fullName || fullName.length < 2) {
    redirect('/me?error=' + encodeURIComponent('Please enter your full name.'))
  }

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: fullName,
      phone: phone || null,
      default_campus_id: defaultCampusId,
    })
    .eq('id', user.id)

  if (error) {
    redirect('/me?error=' + encodeURIComponent('Could not save profile. Please try again.'))
  }

  revalidatePath('/me')
  revalidatePath('/')
  redirect('/me?saved=1')
}

export async function signOutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/')
}
