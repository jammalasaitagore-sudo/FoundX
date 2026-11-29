import { supabaseAdmin } from '../config/supabase.js';
import { sendMail } from './mailer.js';
import { notificationEmail } from './email.templates.js';

/**
 * Inserts in-app notifications and mirrors each one to email (when SMTP is
 * configured). Failures never break the request that triggered them.
 *
 * Emails are deliberately not awaited: the API answers immediately and the
 * mail goes out in the background.
 */
export async function notify(rows) {
  const list = Array.isArray(rows) ? rows : [rows];
  const payload = list
    .filter((row) => row && row.user_id)
    .map((row) => ({
      user_id: row.user_id,
      type: row.type ?? 'system',
      title: row.title,
      body: row.body ?? null,
      link: row.link ?? null,
    }));

  if (payload.length === 0) return 0;

  const { error } = await supabaseAdmin.from('notifications').insert(payload);
  if (error) {
    console.warn('[FoundX] Could not insert notifications:', error.message);
    return 0;
  }

  void emailRecipients(payload);
  return payload.length;
}

/** Looks up each recipient once, then sends the matching email. */
async function emailRecipients(payload) {
  try {
    const ids = [...new Set(payload.map((row) => row.user_id))];
    const { data: profiles, error } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name')
      .in('id', ids);

    if (error || !profiles?.length) return;

    const byId = new Map(profiles.map((profile) => [profile.id, profile]));

    await Promise.all(
      payload.map(async (row) => {
        const profile = byId.get(row.user_id);
        if (!profile?.email) return;

        const template = notificationEmail({
          name: profile.full_name,
          type: row.type,
          title: row.title,
          body: row.body,
          linkPath: row.link,
        });

        await sendMail({ to: profile.email, subject: template.subject, html: template.html, text: template.text });
      }),
    );
  } catch (error) {
    console.warn('[FoundX] Could not send notification emails:', error.message);
  }
}
