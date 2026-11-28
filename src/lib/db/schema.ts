import {
  pgTable,
  serial,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  date,
  jsonb,
  index,
} from "drizzle-orm/pg-core";

// Inflatables table
export const inflatables = pgTable("inflatables", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 255 }).unique().notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  subtitle: varchar("subtitle", { length: 255 }), // e.g., "13'x13' Bouncer"
  // Legacy single-category column. Kept in sync with categories[0] for
  // backward compatibility; new code should read/write `categories`.
  category: varchar("category", { length: 100 }), // '13x13-bouncers', 'castle-bouncers', etc.
  // An inflatable can belong to multiple categories.
  categories: text("categories").array(),
  description: text("description"),

  // Dimensions
  width: varchar("width", { length: 20 }),
  length: varchar("length", { length: 20 }),
  height: varchar("height", { length: 20 }),
  spaceRequired: varchar("space_required", { length: 50 }),

  // Capacity
  capacityAges2to4: varchar("capacity_ages_2_4", { length: 20 }),
  capacityAges4to7: varchar("capacity_ages_4_7", { length: 20 }),
  capacityAges7to10: varchar("capacity_ages_7_10", { length: 20 }),
  capacityAges10Plus: varchar("capacity_ages_10_plus", { length: 20 }),
  heightRequirement: varchar("height_requirement", { length: 50 }),

  // Adult info
  adultsAllowed: boolean("adults_allowed").default(true),
  adultWeightLimit: varchar("adult_weight_limit", { length: 50 }),
  adultMaxCount: integer("adult_max_count"),

  // Features
  canUseWater: boolean("can_use_water").default(false),
  hasPool: boolean("has_pool").default(false),
  hasSlide: boolean("has_slide").default(false),
  hasBasketballHoop: boolean("has_basketball_hoop").default(false),
  hasClimbingWall: boolean("has_climbing_wall").default(false),
  comboFeatures: text("combo_features"),

  // Setup
  setupSurface: text("setup_surface"),
  powerRequirement: text("power_requirement").default("within 100' of power source"),
  generatorNote: text("generator_note").default("Gas generator available for $100 additional"),

  // Pricing
  price: integer("price"),
  priceNote: varchar("price_note", { length: 255 }),

  // Images
  mainImageUrl: text("main_image_url"),
  videoUrl: text("video_url"),
  galleryImageUrls: text("gallery_image_urls").array(),

  // SEO
  metaTitle: varchar("meta_title", { length: 255 }),
  metaDescription: text("meta_description"),

  // Status
  isActive: boolean("is_active").default(true),
  sortOrder: integer("sort_order").default(0),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Categories table
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 100 }).unique().notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  sortOrder: integer("sort_order").default(0),
});

// Party Packages table
export const partyPackages = pgTable("party_packages", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  price: integer("price").notNull(),
  items: jsonb("items").notNull(), // Array of { quantity: number, name: string }
  imageUrl: text("image_url"),
  isActive: boolean("is_active").default(true),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Testimonials table
export const testimonials = pgTable("testimonials", {
  id: serial("id").primaryKey(),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  location: varchar("location", { length: 255 }),
  content: text("content").notNull(),
  rating: integer("rating").default(5),
  featured: boolean("featured").default(false),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

// Contact Form Submissions (Inquiries)
export const inquiries = pgTable("inquiries", {
  id: serial("id").primaryKey(),

  // Contact info
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 50 }),
  email: varchar("email", { length: 255 }).notNull(),

  // Address
  address: varchar("address", { length: 255 }),
  address2: varchar("address2", { length: 255 }),
  city: varchar("city", { length: 100 }),
  state: varchar("state", { length: 50 }),
  zip: varchar("zip", { length: 20 }),

  // Event details
  requestedDate: date("requested_date"),
  requestedTime: varchar("requested_time", { length: 50 }),
  requestedJumpy: varchar("requested_jumpy", { length: 255 }),

  // Marketing
  referralSource: varchar("referral_source", { length: 100 }),

  // Additional info
  eventDetails: text("event_details"),

  // Status
  status: varchar("status", { length: 50 }).default("new"),
  notes: text("notes"),

  createdAt: timestamp("created_at").defaultNow(),
});

// FAQ Items
export const faqs = pgTable("faqs", {
  id: serial("id").primaryKey(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  sortOrder: integer("sort_order").default(0),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

// Site Settings (key-value store)
export const settings = pgTable("settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: text("value"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Admin Users
export const adminUsers = pgTable("admin_users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).unique().notNull(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }),
  role: varchar("role", { length: 50 }).default("admin"), // 'admin' or 'super_admin'
  createdAt: timestamp("created_at").defaultNow(),
});

// Email Logs - tracks all outgoing emails
export const emailLogs = pgTable("email_logs", {
  id: serial("id").primaryKey(),

  // Email details
  recipient: varchar("recipient", { length: 255 }).notNull(),
  subject: varchar("subject", { length: 500 }).notNull(),

  // Status: 'sent', 'failed', 'pending'
  status: varchar("status", { length: 50 }).notNull(),

  // Error message if failed
  errorMessage: text("error_message"),

  // Elastic Email response data
  messageId: varchar("message_id", { length: 255 }),
  transactionId: varchar("transaction_id", { length: 255 }),

  // Context - what triggered this email
  emailType: varchar("email_type", { length: 100 }).notNull(), // 'contact_notification', 'contact_confirmation', etc.
  relatedInquiryId: integer("related_inquiry_id"),

  // Timestamps
  createdAt: timestamp("created_at").defaultNow(),
});

// Blog posts: monthly "Jumpy of the Month" features, season recaps and guides.
// A post is public only when status is 'published' AND publish_at has passed,
// so posts can be written ahead and go live on their own.
export interface BlogImage {
  url: string;
  alt: string;
  caption?: string;
}

export interface BlogFaq {
  question: string;
  answer: string;
}

export const blogPosts = pgTable("blog_posts", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 255 }).unique().notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  postType: varchar("post_type", { length: 50 }).notNull().default("jumpy-of-the-month"),

  // Short, direct answer shown at the top of the post ("quick answer" for
  // answer engines); also the default meta description.
  summary: text("summary"),
  content: text("content").notNull().default(""), // Markdown
  seasonalTip: text("seasonal_tip"),

  coverImageUrl: text("cover_image_url"),
  coverImageAlt: varchar("cover_image_alt", { length: 255 }),
  gallery: jsonb("gallery").$type<BlogImage[]>().default([]),
  faqs: jsonb("faqs").$type<BlogFaq[]>().default([]),

  featuredInflatableId: integer("featured_inflatable_id").references(
    () => inflatables.id,
    { onDelete: "set null" }
  ),
  authorName: varchar("author_name", { length: 255 }),

  metaTitle: varchar("meta_title", { length: 255 }),
  metaDescription: text("meta_description"),

  status: varchar("status", { length: 20 }).notNull().default("draft"), // 'draft' | 'published'
  publishAt: timestamp("publish_at", { withTimezone: true }),
  // Secret for the shareable /blog/preview/<token> link.
  previewToken: varchar("preview_token", { length: 64 }).unique().notNull(),

  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("blog_posts_status_publish_at_idx").on(table.status, table.publishAt),
]);

// Shareable photo-upload links (/upload/<token>): Joe or an admin drops party
// photos there and they land in the media library for blog posts.
export const uploadSessions = pgTable("upload_sessions", {
  id: serial("id").primaryKey(),
  token: varchar("token", { length: 64 }).unique().notNull(),
  label: varchar("label", { length: 255 }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

// Photos and videos available to blog posts (uploaded via a link or imported
// from a URL). Dimensions help pick layouts (portrait vs landscape).
export const blogMedia = pgTable("blog_media", {
  id: serial("id").primaryKey(),
  url: text("url").unique().notNull(),
  pathname: text("pathname").notNull(),
  contentType: varchar("content_type", { length: 100 }),
  size: integer("size"),
  width: integer("width"),
  height: integer("height"),
  originalName: varchar("original_name", { length: 255 }),
  note: text("note"), // uploader's note, e.g. "Communion party in Edison"
  source: varchar("source", { length: 20 }).notNull().default("upload-link"), // 'upload-link' | 'url-import'
  uploadSessionId: integer("upload_session_id").references(() => uploadSessions.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

// OAuth 2.1 for the Claude connector (MCP). Clients register themselves;
// an admin approves access by signing in. Only hashes of codes and tokens
// are stored.
export const oauthClients = pgTable("oauth_clients", {
  id: varchar("id", { length: 64 }).primaryKey(),
  name: varchar("name", { length: 255 }),
  redirectUris: text("redirect_uris").array().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const oauthCodes = pgTable("oauth_codes", {
  codeHash: varchar("code_hash", { length: 64 }).primaryKey(),
  clientId: varchar("client_id", { length: 64 })
    .notNull()
    .references(() => oauthClients.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  codeChallenge: varchar("code_challenge", { length: 128 }).notNull(),
  scope: varchar("scope", { length: 255 }),
  resource: text("resource"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const oauthTokens = pgTable("oauth_tokens", {
  id: serial("id").primaryKey(),
  accessTokenHash: varchar("access_token_hash", { length: 64 }).unique().notNull(),
  refreshTokenHash: varchar("refresh_token_hash", { length: 64 }).unique(),
  clientId: varchar("client_id", { length: 64 })
    .notNull()
    .references(() => oauthClients.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull(),
  scope: varchar("scope", { length: 255 }),
  accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }).notNull(),
  refreshExpiresAt: timestamp("refresh_expires_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

// Type exports for use in the application
export type Inflatable = typeof inflatables.$inferSelect;
export type NewInflatable = typeof inflatables.$inferInsert;

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;

export type PartyPackage = typeof partyPackages.$inferSelect;
export type NewPartyPackage = typeof partyPackages.$inferInsert;

export type Testimonial = typeof testimonials.$inferSelect;
export type NewTestimonial = typeof testimonials.$inferInsert;

export type Inquiry = typeof inquiries.$inferSelect;
export type NewInquiry = typeof inquiries.$inferInsert;

export type FAQ = typeof faqs.$inferSelect;
export type NewFAQ = typeof faqs.$inferInsert;

export type Setting = typeof settings.$inferSelect;
export type NewSetting = typeof settings.$inferInsert;

export type AdminUser = typeof adminUsers.$inferSelect;
export type NewAdminUser = typeof adminUsers.$inferInsert;

export type EmailLog = typeof emailLogs.$inferSelect;
export type NewEmailLog = typeof emailLogs.$inferInsert;

export type BlogPost = typeof blogPosts.$inferSelect;
export type NewBlogPost = typeof blogPosts.$inferInsert;

export type UploadSession = typeof uploadSessions.$inferSelect;
export type BlogMediaItem = typeof blogMedia.$inferSelect;
export type OAuthClient = typeof oauthClients.$inferSelect;
export type OAuthToken = typeof oauthTokens.$inferSelect;
