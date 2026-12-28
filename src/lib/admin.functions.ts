import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { invalidateAdminCache, requireAdmin, requireStaff } from "./admin-auth";
import { isProductImageUrl } from "./image-url";

const idSchema = z.object({ id: z.string().uuid() });
const nullableDate = z.string().trim().max(40).nullish();

/* ------------------------------- Dashboard ------------------------------- */

export const adminNavCounts = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { getNavCounts } = await import("./admin.server");
    return getNavCounts();
  });

export const adminDashboard = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { getDashboard } = await import("./admin.server");
    return getDashboard();
  });

export const adminSalesReport = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) =>
    z
      .object({
        from: nullableDate,
        to: nullableDate,
        bucket: z.enum(["day", "week", "month", "year"]).default("day"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { getSalesReport } = await import("./admin.server");
    return getSalesReport(data.from ?? null, data.to ?? null, data.bucket);
  });

/* -------------------------------- Orders --------------------------------- */

export const adminListOrders = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) =>
    z
      .object({
        status: z.string().default("all"),
        search: z.string().max(100).default(""),
        from: nullableDate,
        to: nullableDate,
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { listOrders } = await import("./admin.server");
    return listOrders({ ...data, from: data.from ?? null, to: data.to ?? null });
  });

export const adminOrderDetail = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const { getOrderDetail } = await import("./admin.server");
    return getOrderDetail(data.id);
  });

export const adminUpdateOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum([
          "pending",
          "confirmed",
          "processing",
          "shipped",
          "out_for_delivery",
          "delivered",
          "cancelled",
        ]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { updateOrderStatus } = await import("./admin.server");
    return updateOrderStatus(data.id, data.status);
  });

export const adminUpdatePaymentStatus = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), payment_status: z.enum(["unpaid", "paid", "refunded"]) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { updatePaymentStatus } = await import("./admin.server");
    return updatePaymentStatus(data.id, data.payment_status);
  });

export const adminDeleteOrder = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const { deleteOrder } = await import("./admin.server");
    return deleteOrder(data.id);
  });

/* ------------------------------- Products -------------------------------- */

const productSchema = z.object({
  id: z.string().uuid().nullish(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).default(""),
  category: z.enum(["men", "women", "unisex"]),
  price: z.number().int().min(0),
  sale_price: z.number().int().min(0).nullish(),
  stock: z.number().int().min(0).nullish(),
  is_featured: z.boolean().default(false),
  is_active: z.boolean().default(true),
  image_url: z
    .string()
    .refine(isProductImageUrl, "Please upload a picture through the shop's image uploader")
    .nullish(),
});

export const adminListProducts = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { listProducts } = await import("./admin.server");
    return listProducts();
  });

export const adminSaveProduct = createServerFn({ method: "POST" })
  .middleware([requireStaff, invalidateAdminCache])
  .inputValidator((d) => productSchema.parse(d))
  .handler(async ({ data }) => {
    const { saveProduct } = await import("./admin.server");
    return saveProduct({
      ...data,
      id: data.id ?? null,
      sale_price: data.sale_price ?? null,
      stock: data.stock ?? null,
      image_url: data.image_url ?? null,
    });
  });

export const adminSetProductActive = createServerFn({ method: "POST" })
  .middleware([requireStaff, invalidateAdminCache])
  .inputValidator((d) => z.object({ id: z.string().uuid(), is_active: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { setProductActive } = await import("./admin.server");
    return setProductActive(data.id, data.is_active);
  });

export const adminSetProductFeatured = createServerFn({ method: "POST" })
  .middleware([requireStaff, invalidateAdminCache])
  .inputValidator((d) => z.object({ id: z.string().uuid(), is_featured: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { setProductFeatured } = await import("./admin.server");
    return setProductFeatured(data.id, data.is_featured);
  });

export const adminDeleteProduct = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const { deleteProduct } = await import("./admin.server");
    return deleteProduct(data.id);
  });

/* ------------------------------- Customers ------------------------------- */

export const adminListCustomers = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) => z.object({ search: z.string().max(100).default("") }).parse(d))
  .handler(async ({ data }) => {
    const { listCustomers } = await import("./admin.server");
    return listCustomers(data.search);
  });

export const adminListProfiles = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { listProfiles } = await import("./admin.server");
    return listProfiles();
  });

export const adminSetProfileBlocked = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) => z.object({ id: z.string().uuid(), is_blocked: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { setProfileBlocked } = await import("./admin.server");
    return setProfileBlocked(data.id, data.is_blocked);
  });

/* -------------------------------- Coupons -------------------------------- */

const couponSchema = z.object({
  id: z.string().uuid().nullish(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "3-30 letters, digits, - or _"),
  discount_type: z.enum(["percent", "fixed"]),
  discount_value: z.number().int().min(1).max(100000),
  min_order_amount: z.number().int().min(0).default(0),
  max_uses: z.number().int().min(1).nullish(),
  expires_at: nullableDate,
  is_active: z.boolean().default(true),
});

export const adminListCoupons = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { listCoupons } = await import("./admin.server");
    return listCoupons();
  });

export const adminSaveCoupon = createServerFn({ method: "POST" })
  .middleware([requireStaff, invalidateAdminCache])
  .inputValidator((d) => couponSchema.parse(d))
  .handler(async ({ data }) => {
    const { saveCoupon } = await import("./admin.server");
    return saveCoupon({ ...data, id: data.id ?? null, max_uses: data.max_uses ?? null, expires_at: data.expires_at ?? null });
  });

export const adminSetCouponActive = createServerFn({ method: "POST" })
  .middleware([requireStaff, invalidateAdminCache])
  .inputValidator((d) => z.object({ id: z.string().uuid(), is_active: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const { setCouponActive } = await import("./admin.server");
    return setCouponActive(data.id, data.is_active);
  });

export const adminDeleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const { deleteCoupon } = await import("./admin.server");
    return deleteCoupon(data.id);
  });

/* -------------------------------- Reviews -------------------------------- */

const reviewSchema = z.object({
  id: z.string().uuid().nullish(),
  product_id: z.string().uuid(),
  reviewer_name: z.string().trim().min(1).max(80),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(1).max(1000),
  status: z.enum(["pending", "approved", "rejected"]).default("approved"),
  is_demo: z.boolean().default(false),
});

export const adminListReviews = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) => z.object({ status: z.string().default("all") }).parse(d))
  .handler(async ({ data }) => {
    const { listReviews } = await import("./admin.server");
    return listReviews(data.status);
  });

export const adminSaveReview = createServerFn({ method: "POST" })
  .middleware([requireStaff, invalidateAdminCache])
  .inputValidator((d) => reviewSchema.parse(d))
  .handler(async ({ data }) => {
    const { saveReview } = await import("./admin.server");
    return saveReview({ ...data, id: data.id ?? null });
  });

export const adminModerateReview = createServerFn({ method: "POST" })
  .middleware([requireStaff, invalidateAdminCache])
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), status: z.enum(["pending", "approved", "rejected"]) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { moderateReview } = await import("./admin.server");
    return moderateReview(data.id, data.status);
  });

export const adminDeleteReview = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const { deleteReview } = await import("./admin.server");
    return deleteReview(data.id);
  });

/* -------------------------------- Settings ------------------------------- */

export const adminGetSettings = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { getSettings } = await import("./admin.server");
    return getSettings();
  });

export const adminSaveSettings = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) =>
    z
      .object({
        shop_name: z.string().trim().min(2).max(100),
        whatsapp_number: z.string().trim().min(7).max(20),
        phone_display: z.string().trim().max(30),
        contact_email: z.string().trim().max(150).nullish(),
        address: z.string().trim().max(300).nullish(),
        currency_symbol: z.string().trim().max(6).default("Rs."),
        notify_new_orders: z.boolean().default(true),
        notify_new_messages: z.boolean().default(true),
        instagram_url: z.string().trim().max(300).nullish(),
        facebook_url: z.string().trim().max(300).nullish(),
        tiktok_url: z.string().trim().max(300).nullish(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { saveSettings } = await import("./admin.server");
    return saveSettings({
      ...data,
      contact_email: data.contact_email ?? null,
      address: data.address ?? null,
      instagram_url: data.instagram_url ?? null,
      facebook_url: data.facebook_url ?? null,
      tiktok_url: data.tiktok_url ?? null,
    });
  });

/* -------------------------------- Messages ------------------------------- */

export const adminListMessages = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { listMessages } = await import("./admin.server");
    return listMessages();
  });

export const adminDeleteMessage = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const { deleteMessage } = await import("./admin.server");
    return deleteMessage(data.id);
  });

/* ---------------------------------- FAQs --------------------------------- */

export const adminListFaqs = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { listFaqs } = await import("./admin.server");
    return listFaqs();
  });

export const adminSaveFaq = createServerFn({ method: "POST" })
  .middleware([requireStaff, invalidateAdminCache])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().nullish(),
        question: z.string().trim().min(3).max(300),
        answer: z.string().trim().min(3).max(2000),
        category: z.string().trim().max(60).default("general"),
        sort_order: z.number().int().min(0).default(0),
        is_active: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { saveFaq } = await import("./admin.server");
    return saveFaq({ ...data, id: data.id ?? null });
  });

export const adminDeleteFaq = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const { deleteFaq } = await import("./admin.server");
    return deleteFaq(data.id);
  });

/* ------------------------------ Newsletter ------------------------------- */

export const adminListSubscribers = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { listSubscribers } = await import("./admin.server");
    return listSubscribers();
  });

export const adminDeleteSubscriber = createServerFn({ method: "POST" })
  .middleware([requireAdmin, invalidateAdminCache])
  .inputValidator((d) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const { deleteSubscriber } = await import("./admin.server");
    return deleteSubscriber(data.id);
  });

/* -------------------------------- Reports -------------------------------- */

export const adminTopProducts = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) => z.object({ limit: z.number().int().min(1).max(50).default(10) }).parse(d))
  .handler(async ({ data }) => {
    const { getTopProducts } = await import("./admin.server");
    return getTopProducts(data.limit);
  });

export const adminCategoryPerformance = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .handler(async () => {
    const { getCategoryPerformance } = await import("./admin.server");
    return getCategoryPerformance();
  });
/* ------------------- Server-side paginated list RPCs --------------------- */

const pageSchema = z.object({
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
});

export const adminListProductsPage = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) =>
    pageSchema.extend({ search: z.string().max(100).default("") }).parse(d),
  )
  .handler(async ({ data }) => {
    const { listProductsPage } = await import("./admin.server");
    return listProductsPage(data);
  });

export const adminListReviewsPage = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) =>
    pageSchema.extend({ status: z.string().max(20).default("all") }).parse(d),
  )
  .handler(async ({ data }) => {
    const { listReviewsPage } = await import("./admin.server");
    return listReviewsPage(data);
  });

export const adminListCouponsPage = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) => pageSchema.parse(d))
  .handler(async ({ data }) => {
    const { listCouponsPage } = await import("./admin.server");
    return listCouponsPage(data);
  });

export const adminListMessagesPage = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) => pageSchema.parse(d))
  .handler(async ({ data }) => {
    const { listMessagesPage } = await import("./admin.server");
    return listMessagesPage(data);
  });

export const adminListSubscribersPage = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) => pageSchema.parse(d))
  .handler(async ({ data }) => {
    const { listSubscribersPage } = await import("./admin.server");
    return listSubscribersPage(data);
  });

export const adminListProfilesPage = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) => pageSchema.parse(d))
  .handler(async ({ data }) => {
    const { listProfilesPage } = await import("./admin.server");
    return listProfilesPage(data);
  });

export const adminListCustomersPage = createServerFn({ method: "GET" })
  .middleware([requireStaff])
  .inputValidator((d) =>
    pageSchema.extend({ search: z.string().max(100).default("") }).parse(d),
  )
  .handler(async ({ data }) => {
    const { listCustomersPage } = await import("./admin.server");
    return listCustomersPage(data);
  });

export const adminActivityLog = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ limit: z.number().int().min(1).max(100).default(50) }).parse(d ?? {}))
  .handler(async ({ data }) => {
    const { listActivity } = await import("./admin.server");
    return listActivity(data.limit);
  });
