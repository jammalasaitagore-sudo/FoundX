import { supabaseAdmin } from '../config/supabase.js';

const STOP_WORDS = new Set([
  'the', 'and', 'with', 'from', 'near', 'lost', 'found', 'this', 'that', 'have',
  'has', 'was', 'for', 'not', 'but', 'are', 'its', 'his', 'her', 'some', 'very',
  'black', 'white', 'blue', 'red', 'green', 'grey', 'gray', 'small', 'large',
]);

/** Meaningful words in a title, used for overlap scoring. */
export function tokenize(text = '') {
  return [
    ...new Set(
      String(text)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length > 2 && !STOP_WORDS.has(word)),
    ),
  ].slice(0, 8);
}

/**
 * Custom feature: duplicate-item alerts.
 *
 * When someone reports a LOST item, a matching FOUND report (or the reverse)
 * is very likely the same object. We score recent listings of the opposite
 * type on word overlap, same category and same building, and return the
 * strongest matches so the UI can say "is this the item you lost?".
 */
export async function findPossibleDuplicates(item) {
  const oppositeType = item.listing_type === 'lost' ? 'found' : 'lost';
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabaseAdmin
    .from('items')
    .select('id, title, description, listing_type, status, location, campus_building, event_date, created_at, category_id, user_id')
    .eq('listing_type', oppositeType)
    .neq('status', 'archived')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error || !data?.length) return [];

  const tokens = tokenize(item.title);

  const scored = data
    .map((candidate) => {
      const haystack = `${candidate.title} ${candidate.description} ${candidate.location}`.toLowerCase();
      const overlap = tokens.filter((token) => haystack.includes(token)).length;

      let score = overlap * 2;
      if (item.category_id && candidate.category_id === item.category_id) score += 2;
      if (item.campus_building && candidate.campus_building === item.campus_building) score += 2;
      if (candidate.status === 'open') score += 1;

      return { ...candidate, match_score: score, matched_words: tokens.filter((t) => haystack.includes(t)) };
    })
    .filter((candidate) => candidate.match_score >= 4)
    .sort((a, b) => b.match_score - a.match_score)
    .slice(0, 3);

  return scored;
}

/** Sends a duplicate_alert notification to the owner of each matched listing. */
export async function notifyDuplicateOwners(matches, newItem, actorId) {
  const recipients = matches
    .map((match) => match.user_id)
    .filter((id) => id && id !== actorId);

  if (recipients.length === 0) return 0;

  const rows = [...new Set(recipients)].map((userId) => ({
    user_id: userId,
    type: 'duplicate_alert',
    title: 'A similar item was just reported',
    body: `"${newItem.title}" (${newItem.listing_type}) looks like it could match your listing. Check it before someone else claims it.`,
    link: `/item.html?id=${newItem.id}`,
  }));

  const { error } = await supabaseAdmin.from('notifications').insert(rows);
  if (error) {
    console.warn('[FoundX] Could not create duplicate notifications:', error.message);
    return 0;
  }
  return rows.length;
}
