import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  numeric,
  date,
  index,
  customType,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "mitarbeiter"] }).notNull().default("mitarbeiter"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(), // SHA-256 des Session-Tokens
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    username: text("username").notNull(),
    ip: text("ip").notNull(),
    success: boolean("success").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("login_attempts_user_idx").on(t.username, t.createdAt),
    index("login_attempts_ip_idx").on(t.ip, t.createdAt),
  ],
);

export const brands = pgTable("brands", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  defaultVatRate: integer("default_vat_rate"),
  defaultMarginPercent: numeric("default_margin_percent", { precision: 8, scale: 2 }), // Marge % auf EK
});

export const suppliers = pgTable("suppliers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  customerNo: text("customer_no"),
  contactPerson: text("contact_person"),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  notes: text("notes"),
});

export const images = pgTable("images", {
  id: serial("id").primaryKey(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const articles = pgTable(
  "articles",
  {
    id: serial("id").primaryKey(),
    ean: text("ean").unique(),
    articleNo: text("article_no"),
    name: text("name").notNull(),
    description: text("description"),
    brandId: integer("brand_id").references(() => brands.id, { onDelete: "set null" }),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    supplierArticleNo: text("supplier_article_no"),
    contentAmount: numeric("content_amount", { precision: 12, scale: 3 }),
    contentUnit: text("content_unit"), // g | kg | ml | l | stk
    vatRate: integer("vat_rate").notNull().default(19),
    purchasePriceNet: numeric("purchase_price_net", { precision: 12, scale: 4 }),
    salePriceGross: numeric("sale_price_gross", { precision: 10, scale: 2 }),
    marginPercent: numeric("margin_percent", { precision: 8, scale: 2 }), // Marge % auf EK
    depositAmount: numeric("deposit_amount", { precision: 6, scale: 2 }), // Pfand (wird zzgl. ausgewiesen)
    imageUrl: text("image_url"),
    mhdWarnDays: integer("mhd_warn_days"),
    minStock: integer("min_stock"),
    active: boolean("active").notNull().default(true),
    priceChangedAt: timestamp("price_changed_at", { withTimezone: true }),
    labelPrintedAt: timestamp("label_printed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("articles_name_idx").on(t.name),
    index("articles_category_idx").on(t.categoryId),
    index("articles_supplier_idx").on(t.supplierId),
    index("articles_brand_idx").on(t.brandId),
  ],
);

export const batches = pgTable(
  "batches",
  {
    id: serial("id").primaryKey(),
    articleId: integer("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    batchNo: text("batch_no"),
    bestBefore: date("best_before", { mode: "string" }),
    quantity: integer("quantity").notNull().default(0),
    receivedAt: date("received_at", { mode: "string" }).notNull().defaultNow(),
    supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    purchasePriceNet: numeric("purchase_price_net", { precision: 12, scale: 4 }),
    note: text("note"),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("batches_article_idx").on(t.articleId),
    index("batches_best_before_idx").on(t.bestBefore),
  ],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// ---- Testkasse (nur für private Tests, keine echten Verkäufe, kein Einfluss auf Bestand/Chargen) ----

export const zReports = pgTable("z_reports", {
  id: serial("id").primaryKey(), // Z-Nr.
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
  periodFrom: timestamp("period_from", { withTimezone: true }),
  periodTo: timestamp("period_to", { withTimezone: true }).notNull(),
  summary: text("summary").notNull(), // Momentaufnahme als JSON (ZSummary aus src/lib/kasse.ts)
});

export const sales = pgTable(
  "sales",
  {
    id: serial("id").primaryKey(), // Bon-Nr.
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    cashierName: text("cashier_name").notNull(),
    payment: text("payment", { enum: ["bar", "karte"] }).notNull(),
    total: integer("total").notNull(), // Cent, brutto inkl. Pfand
    given: integer("given"), // Cent, nur bei Bar
    change: integer("change"), // Cent, nur bei Bar
    zReportId: integer("z_report_id").references(() => zReports.id, { onDelete: "set null" }),
  },
  (t) => [index("sales_z_report_idx").on(t.zReportId), index("sales_created_idx").on(t.createdAt)],
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: serial("id").primaryKey(),
    saleId: integer("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    articleId: integer("article_id").references(() => articles.id, { onDelete: "set null" }),
    ean: text("ean"),
    name: text("name").notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: integer("unit_price").notNull(), // Cent, VK brutto je Stück
    deposit: integer("deposit").notNull().default(0), // Cent, Pfand je Stück
    vatRate: integer("vat_rate").notNull(),
  },
  (t) => [index("sale_items_sale_idx").on(t.saleId)],
);

export type User = typeof users.$inferSelect;
export type Article = typeof articles.$inferSelect;
export type Batch = typeof batches.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Brand = typeof brands.$inferSelect;
