/**
 * Kerala Explorer Hub — entity types
 * Shapes of the documents stored in Firestore (field names kept snake_case
 * so existing components keep working). Document ids are Firestore ids.
 * See docs/CHANGELOG.md for the collection map.
 */

export type UserRole = "admin" | "moderator" | "user";
/** What a destination record IS — drives which page layout and tabs render. */
export type ContentType = "destination" | "food";
export type EntryFeeType = "free" | "paid" | "unconfirmed";
export type ApprovalStatus = "pending" | "approved" | "rejected";
export type HotelType = "hotel" | "resort" | "homestay" | "guesthouse" | "other";
export type RestaurantType = "restaurant" | "cafe" | "local" | "other";
export type UserStatus = "active" | "suspended" | "banned";
export type ContentStatus = "draft" | "published" | "archived";
export type ArticleStatus = "draft" | "pending" | "published" | "rejected" | "archived";
export type CommentStatus = "active" | "pending" | "approved" | "hidden" | "removed" | "spam";
export type CommentReportReason =
  | "spam"
  | "harassment"
  | "hate_speech"
  | "inappropriate"
  | "misinformation"
  | "scam"
  | "other";
export type CommentReportStatus = "open" | "reviewed" | "dismissed" | "actioned";
export type RequestType =
  | "suggest_destination"
  | "suggest_category"
  | "suggest_edit"
  | "report_wrong_info"
  | "report_duplicate"
  | "report_abuse"
  | "write_article";
export type RequestStatus = "pending" | "approved" | "rejected" | "merged";
export type RequestPriority = "low" | "medium" | "high";
export type ReportStatus = "pending" | "resolved" | "dismissed";
export type SuggestionType = "category" | "subcategory" | "destination" | "food" | "festival" | "other";
export type SuggestionStatus = "submitted" | "under_review" | "claimed" | "approved" | "rejected" | "needs_changes";
export type NotificationType =
  | "suggestion_submitted"
  | "suggestion_under_review"
  | "suggestion_claimed"
  | "suggestion_approved"
  | "suggestion_rejected"
  | "suggestion_needs_changes"
  | "role_changed"
  | "account_status_changed";

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  bio: string | null;
  phone: string | null;
  country: string | null;
  state: string | null;
  district: string | null;
  role: UserRole;
  status: UserStatus;
  is_super_admin: boolean;
  promoted_by: string | null;
  promoted_at: string | null;
  created_at: string;
  updated_at: string;
  last_login: string | null;
}

export interface District {
  id: string;
  name: string;
  slug: string;
  hero_image: string | null;
  banner_image: string | null;
  description: string | null;
  history: string | null;
  culture: string | null;
  population: string | null;
  area: string | null;
  weather: string | null;
  best_season: string | null;
  nearest_airport: string | null;
  nearest_railway: string | null;
  latitude: number | null;
  longitude: number | null;
  meta_title: string | null;
  meta_description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  image: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subcategory {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  display_order: number;
  created_at: string;
}

export interface SubSubcategory {
  id: string;
  subcategory_id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  display_order: number;
  created_at: string;
}

export interface Destination {
  id: string;
  district_id: string;
  category_id: string;
  subcategory_id: string | null;
  sub_subcategory_id: string | null;
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  history: string | null;
  latitude: number | null;
  longitude: number | null;
  google_maps: string | null;
  opening_hours: string | null;
  /** Legacy free-text fee. Prefer entry_fee_type + entry_fee_amount. */
  entry_fee: string | null;
  entry_fee_type: EntryFeeType | null;
  entry_fee_amount: string | null;
  /** "destination" (tourist place) or "food" (a dish). Missing = destination. */
  content_type: ContentType;
  things_to_do: string[];
  /** Food pages only. */
  ingredients: string[];
  preparation: string | null;
  origin: string | null;
  parking: string | null;
  best_time: string | null;
  nearest_airport: string | null;
  nearest_railway: string | null;
  address: string | null;
  tags: string[];
  tips: string[];
  featured: boolean;
  verified: boolean;
  status: ContentStatus;
  thumbnail: string | null;
  cover_image: string | null;
  video: string | null;
  rating: number;
  review_count: number;
  view_count: number;
  created_at: string;
  updated_at: string;
}

/** Destination joined with its taxonomy names (as returned by services). */
export interface DestinationWithRelations extends Destination {
  district: Pick<District, "id" | "name" | "slug"> | null;
  category: Pick<Category, "id" | "name" | "slug" | "icon"> | null;
  subcategory: Pick<Subcategory, "id" | "name" | "slug"> | null;
}

export interface DestinationGalleryItem {
  id: string;
  destination_id: string;
  image_url: string;
  caption: string | null;
  uploaded_by: string | null;
  approved: boolean;
  created_at: string;
}

export interface Article {
  featured_order?: number | null;
  id: string;
  author_id: string | null;
  title: string;
  slug: string;
  summary: string | null;
  content: string | null;
  featured_image: string | null;
  status: ArticleStatus;
  featured: boolean;
  views: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  district_id: string | null;
  category_id: string | null;
  tags: string[];
  reading_time: number | null;
  gallery_images: string[];
}

export interface Comment {
  id: string;
  destination_id: string | null;
  article_id: string | null;
  user_id: string;
  parent_comment_id: string | null;
  comment: string;
  status: CommentStatus;
  likes: number;
  created_at: string;
  updated_at: string;
  edited_at: string | null;
  // Dynamic / joined properties
  likes_count?: number;
  replies_count?: number;
  user_has_liked?: boolean;
  profile?: {
    id: string;
    full_name: string | null;
    username: string | null;
    avatar_url: string | null;
    badges?: Array<{ id: string; name: string; icon: string; color: string; description: string; tick?: boolean }>;
  } | null;
}

export interface CommentLike {
  id: string;
  comment_id: string;
  user_id: string;
  created_at: string;
}

export interface CommentReport {
  id: string;
  comment_id: string;
  reported_by: string;
  reason: CommentReportReason;
  details: string | null;
  status: CommentReportStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  comment_data?: Comment | null;
  reporter_profile?: {
    id: string;
    full_name: string | null;
    username: string | null;
    avatar_url: string | null;
  } | null;
}

export interface CommunityPhoto {
  id: string;
  destination_id: string;
  user_id: string;
  image: string;
  caption: string | null;
  approved: boolean;
  rejected_reason: string | null;
  created_at: string;
}

export interface SavedPlace {
  id: string;
  user_id: string;
  destination_id: string;
  created_at: string;
}

export interface Review {
  id: string;
  destination_id: string;
  user_id: string;
  rating: number;
  review: string | null;
  created_at: string;
}

export interface AdminRequest {
  id: string;
  user_id: string;
  type: RequestType;
  title: string;
  description: string | null;
  status: RequestStatus;
  priority: RequestPriority;
  admin_comment: string | null;
  created_at: string;
}

export interface Report {
  id: string;
  reported_by: string;
  target_type: string;
  target_id: string | null;
  reason: string | null;
  status: ReportStatus;
  created_at: string;
}

export interface AuditLog {
  id: string;
  admin_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  old_value: unknown;
  new_value: unknown;
  ip_address: string | null;
  browser: string | null;
  created_at: string;
}

export interface Settings {
  id: string;
  website_name: string | null;
  logo: string | null;
  favicon: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  maintenance_mode: boolean;
  privacy_policy: string | null;
  terms: string | null;
  created_at: string;
  updated_at: string;
}

export interface LandingPage {
  id: string;
  hero_title: string | null;
  hero_subtitle: string | null;
  hero_image: string | null;
  hero_video: string | null;
  featured_destinations: string[];
  featured_articles: string[];
  updated_at: string;
}

export interface Suggestion {
  id: string;
  user_id: string;
  suggestion_type: SuggestionType;
  title: string;
  description: string;
  data: Record<string, unknown>;
  images: string[];
  district_id: string | null;
  category_id: string | null;
  tags: string[];
  status: SuggestionStatus;
  claimed_by: string | null;
  claimed_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  review_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SuggestionWithRelations extends Suggestion {
  user?: {
    id: string;
    full_name: string | null;
    username: string | null;
    email: string | null;
    avatar_url: string | null;
  } | null;
  claimed_by_user?: {
    id: string;
    full_name: string | null;
    username: string | null;
  } | null;
  reviewed_by_user?: {
    id: string;
    full_name: string | null;
    username: string | null;
  } | null;
  district?: {
    id: string;
    name: string;
    slug: string;
  } | null;
  category?: {
    id: string;
    name: string;
    slug: string;
  } | null;
}

export interface SuggestionReview {
  id: string;
  suggestion_id: string;
  reviewed_by: string;
  original_data: Record<string, unknown>;
  edited_data: Record<string, unknown> | null;
  action: SuggestionStatus;
  rejection_reason: string | null;
  review_notes: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  data: Record<string, unknown> | null;
  read: boolean;
  created_at: string;
}

/** Fields shared by hotel and restaurant listings. */
export interface BusinessBase {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Derived from latitude/longitude on every save; used for radius search. */
  geohash: string | null;
  district_id: string | null;
  image: string | null;
  images: string[];
  rating: number | null;
  review_count: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  facilities: string[];
  verified: boolean;
  approval_status: ApprovalStatus;
  created_at: string;
  updated_at: string;
}

export interface Hotel extends BusinessBase {
  property_type: HotelType;
  /** Price per night in INR, only when verified. */
  price_per_night: number | null;
}

export interface Restaurant extends BusinessBase {
  restaurant_type: RestaurantType;
  cuisines: string[];
  /** Free text, e.g. "₹300–600 for two". Only when verified. */
  price_range: string | null;
  opening_hours: string | null;
}

export type NearbyListing<T> = T & { distanceKm: number };

/** A business submitted for review; approving it creates a hotel/restaurant. */
export interface BusinessSubmission {
  id: string;
  submitted_by: string;
  kind: "hotel" | "restaurant";
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  website: string | null;
  notes: string | null;
  status: ApprovalStatus;
  rejection_reason: string | null;
  reviewed_by: string | null;
  listing_id: string | null;
  created_at: string;
}

// ---- Firestore CMS documents ----------------------------------------
export type EventStatus = "draft" | "published" | "archived";
/** Derived at read time from the IST calendar window; never stored. */
export type EventPhase = "upcoming" | "happening_now" | "completed";

export interface EventRow {
  image_attribution?: string | null;
  image_license?: string | null;
  image_source?: string | null;
  management?: "auto" | "manual";
  verification?: string;
  cleanup?: string;
  source_url?: string;
  last_verified_at?: string;
  id: string;
  title: string;
  slug: string;
  description: string | null;
  category: string | null;
  district_id: string | null;
  location: string | null;
  cover_image: string | null;
  external_url: string | null;
  start_date: string; // YYYY-MM-DD (Asia/Kolkata)
  end_date: string | null;
  start_time: string | null; // HH:MM:SS (Asia/Kolkata)
  end_time: string | null;
  featured: boolean;
  display_order: number;
  status: EventStatus;
  created_at: string;
  updated_at: string | null;
}

export interface SiteContentRow {
  id: string; // content key
  value: string;
  kind: "text" | "multiline";
  page: string | null;
  updated_by: string | null;
  updated_at: string | null;
}
