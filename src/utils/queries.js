/** Shared PostgREST select strings, so every endpoint returns the same shape. */

export const ITEM_SELECT = `
  id, title, description, listing_type, status, location, campus_building,
  event_date, image_url, contact_info, views, created_at, updated_at,
  category:categories (id, name, slug),
  owner:profiles!items_user_id_fkey (id, full_name, department, roll_number)
`;

export const ITEM_WRITE_SELECT = `
  id, user_id, title, description, listing_type, status, location, campus_building,
  event_date, image_url, contact_info, category_id, views, created_at, updated_at
`;
