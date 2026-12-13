# Database schema

The diagram follows declared Prisma foreign keys. The model definitions below preserve mapped column names, defaults, composite keys and indexes. PostgreSQL checks and partial indexes are also defined in the [migration history](../apps/api/prisma/migrations).

```mermaid
erDiagram
  Venue ||--o{ VenueHall : venue
  Venue |o--o{ Event : venueRecord
  VenueHall |o--o{ Event : hallRecord
  User ||--o{ Booking : user
  Event ||--o{ Booking : event
  Event ||--o{ EventSeat : event
  Booking |o--o{ EventSeat : activeBooking
  Booking ||--o{ BookingSeat : booking
  EventSeat ||--o{ BookingSeat : eventSeat
  User ||--o{ Favourite : user
  Event ||--o{ Favourite : event
  Event ||--o{ SeatHold : event
  User ||--o{ SeatHold : user
  SeatHold ||--o{ SeatHoldItem : hold
  EventSeat ||--o{ SeatHoldItem : eventSeat
  Venue |o--o{ FoodProduct : venue
  Event |o--o{ FoodProduct : event
  Event |o--o{ Coupon : event
  User ||--o{ CommercialOrder : user
  Event ||--o{ CommercialOrder : event
  SeatHold |o--o{ CommercialOrder : hold
  Booking |o--o| CommercialOrder : booking
  CommercialOrder ||--o{ CommercialOrderAddon : order
  FoodProduct ||--o{ CommercialOrderAddon : product
  Coupon ||--o{ CouponRedemption : coupon
  User ||--o{ CouponRedemption : user
  CommercialOrder ||--o| CouponRedemption : order
  CommercialOrder ||--o| Payment : order
  Payment |o--o{ PaymentWebhookEvent : payment
  Payment ||--o{ Refund : payment
  Booking |o--o{ Refund : booking
  Booking ||--o{ IssuedTicket : booking
  Event ||--o{ IssuedTicket : event
  User ||--o{ IssuedTicket : user
  User |o--o{ IssuedTicket : checkedInBy
  IssuedTicket ||--o{ TicketCheckIn : ticket
  Event ||--o{ TicketCheckIn : event
  User ||--o{ TicketCheckIn : scannedBy
  Event ||--o{ Review : event
  User ||--o{ Review : user
  User ||--o{ Notification : user
  User ||--o{ OAuthIdentity : user
```

## User

```prisma
id                String             @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  name              String
  email             String             @unique
  passwordHash      String?            @map("password_hash")
  avatarUrl         String?            @map("avatar_url") @db.VarChar(500)
  disabledAt        DateTime?          @map("disabled_at") @db.Timestamptz(3)
  role              UserRole           @default(CUSTOMER)
  createdAt         DateTime           @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt         DateTime           @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  oauthIdentities   OAuthIdentity[]
  favourites        Favourite[]
  bookings          Booking[]
  seatHolds         SeatHold[]
  commercialOrders  CommercialOrder[]
  couponRedemptions CouponRedemption[]
  issuedTickets     IssuedTicket[]     @relation("TicketOwner")
  checkedInTickets  IssuedTicket[]     @relation("TicketScanner")
  ticketCheckIns    TicketCheckIn[]
  reviews           Review[]
  notifications     Notification[]
  auditLogs         AuditLog[]

  @@map("users")
```

## Venue

```prisma
id           String        @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  name         String        @db.VarChar(160)
  city         String        @db.VarChar(100)
  address      String        @db.VarChar(300)
  venueType    String        @map("venue_type") @db.VarChar(40)
  facilities   Json          @default("[]")
  createdAt    DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt    DateTime      @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  halls        VenueHall[]
  events       Event[]
  foodProducts FoodProduct[]

  @@map("venues")
```

## VenueHall

```prisma
id                String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  venueId           String   @map("venue_id") @db.Uuid
  name              String   @db.VarChar(120)
  capacity          Int
  turnaroundMinutes Int      @default(30) @map("turnaround_minutes")
  layout            Json
  layoutVersion     Int      @default(1) @map("layout_version")
  createdAt         DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  venue             Venue    @relation(fields: [venueId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  events            Event[]

  @@unique([venueId, name])
  @@map("venue_halls")
```

## Event

```prisma
id                 String            @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  eventCode          String            @unique @map("code")
  name               String
  city               String?           @db.VarChar(100)
  language           String?           @db.VarChar(100)
  genre              String?           @db.VarChar(100)
  performer          String?           @db.VarChar(100)
  synopsis           String?           @db.VarChar(1200)
  venue              String
  category           String
  dateTime           DateTime          @map("starts_at") @db.Timestamptz(3)
  ticketPriceMinor   Int               @map("ticket_price_minor")
  seatsAvailable     Int               @map("available_seats")
  totalCapacity      Int               @map("total_capacity")
  bookingMode        BookingMode       @default(GENERAL_ADMISSION) @map("booking_mode")
  venueLayout        Json?             @map("venue_layout")
  publicationStatus  PublicationStatus @default(PUBLISHED) @map("publication_status")
  venueId            String?           @map("venue_id") @db.Uuid
  hallId             String?           @map("hall_id") @db.Uuid
  seriesId           String?           @map("series_id") @db.Uuid
  durationMinutes    Int?              @map("duration_minutes")
  classPrices        Json?             @map("class_prices")
  posterUrl          String?           @map("poster_url") @db.VarChar(500)
  bannerUrl          String?           @map("banner_url") @db.VarChar(500)
  trailerUrl         String?           @map("trailer_url") @db.VarChar(500)
  ageGuidance        String?           @map("age_guidance") @db.VarChar(40)
  organizer          String?           @db.VarChar(120)
  cancellationPolicy String?           @map("cancellation_policy") @db.VarChar(400)
  createdAt          DateTime          @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt          DateTime          @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  deletedAt          DateTime?         @map("deleted_at") @db.Timestamptz(3)
  venueRecord        Venue?            @relation(fields: [venueId], references: [id], onDelete: SetNull, onUpdate: Restrict)
  hallRecord         VenueHall?        @relation(fields: [hallId], references: [id], onDelete: SetNull, onUpdate: Restrict)
  bookings           Booking[]
  favourites         Favourite[]
  eventSeats         EventSeat[]
  seatHolds          SeatHold[]
  foodProducts       FoodProduct[]
  coupons            Coupon[]
  commercialOrders   CommercialOrder[]
  issuedTickets      IssuedTicket[]
  ticketCheckIns     TicketCheckIn[]
  reviews            Review[]

  @@index([seriesId, dateTime])
  @@index([hallId, dateTime])
  @@map("events")
```

## Booking

```prisma
id              String           @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId          String           @map("user_id") @db.Uuid
  eventId         String           @map("event_id") @db.Uuid
  ticketQuantity  Int              @map("ticket_quantity")
  unitPriceMinor  Int              @map("unit_price_minor")
  totalPriceMinor BigInt           @map("total_price_minor")
  currency        String
  bookedAt        DateTime         @map("booked_at") @db.Timestamptz(3)
  status          BookingStatus
  cancelledAt     DateTime?        @map("cancelled_at") @db.Timestamptz(3)
  user            User             @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  event           Event            @relation(fields: [eventId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  activeSeats     EventSeat[]      @relation("ActiveBookingSeats")
  bookingSeats    BookingSeat[]
  commercialOrder CommercialOrder?
  issuedTickets   IssuedTicket[]
  refunds         Refund[]

  @@index([userId, bookedAt(sort: Desc), id])
  @@index([eventId, status])
  @@index([status])
  @@map("bookings")
```

## EventSeat

```prisma
id              String         @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  eventId         String         @map("event_id") @db.Uuid
  seatId          String         @map("seat_id")
  blockId         String         @map("block_id")
  rowLabel        String         @map("row_label")
  seatNumber      Int            @map("seat_number")
  seatClass       String         @map("seat_class")
  activeBookingId String?        @map("active_booking_id") @db.Uuid
  event           Event          @relation(fields: [eventId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  activeBooking   Booking?       @relation("ActiveBookingSeats", fields: [activeBookingId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  bookingSeats    BookingSeat[]
  seatHoldItems   SeatHoldItem[]

  @@unique([eventId, seatId])
  @@index([eventId, activeBookingId])
  @@map("event_seats")
```

## BookingSeat

```prisma
bookingId   String    @map("booking_id") @db.Uuid
  eventSeatId String    @map("event_seat_id") @db.Uuid
  seatId      String    @map("seat_id")
  sortOrder   Int       @map("sort_order")
  booking     Booking   @relation(fields: [bookingId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  eventSeat   EventSeat @relation(fields: [eventSeatId], references: [id], onDelete: Cascade, onUpdate: Restrict)

  @@id([bookingId, eventSeatId])
  @@index([bookingId, sortOrder])
  @@map("booking_seats")
```

## Favourite

```prisma
userId  String @map("user_id") @db.Uuid
  eventId String @map("event_id") @db.Uuid
  user    User   @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  event   Event  @relation(fields: [eventId], references: [id], onDelete: Cascade, onUpdate: Restrict)

  @@id([userId, eventId])
  @@index([eventId])
  @@map("favourites")
```

## SeatHold

```prisma
id                    String           @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  eventId               String           @map("event_id") @db.Uuid
  userId                String           @map("user_id") @db.Uuid
  quantity              Int
  status                SeatHoldStatus   @default(ACTIVE)
  totalTicketPriceMinor BigInt           @map("total_ticket_price_minor")
  expiresAt             DateTime         @map("expires_at") @db.Timestamptz(3)
  createdAt             DateTime         @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt             DateTime         @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  event                 Event            @relation(fields: [eventId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  user                  User             @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  items                 SeatHoldItem[]
  commercialOrders      CommercialOrder[]

  @@index([eventId, status, expiresAt])
  @@index([userId, status])
  @@map("seat_holds")
```

## SeatHoldItem

```prisma
holdId      String    @map("hold_id") @db.Uuid
  eventSeatId String    @map("event_seat_id") @db.Uuid
  seatId      String    @map("seat_id")
  seatClass   String    @map("seat_class")
  priceMinor  Int       @map("price_minor")
  hold        SeatHold  @relation(fields: [holdId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  eventSeat   EventSeat @relation(fields: [eventSeatId], references: [id], onDelete: Cascade, onUpdate: Restrict)

  @@id([holdId, eventSeatId])
  @@index([eventSeatId])
  @@map("seat_hold_items")
```

## FoodProduct

```prisma
id             String                 @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  venueId        String?                @map("venue_id") @db.Uuid
  eventId        String?                @map("event_id") @db.Uuid
  name           String                 @db.VarChar(120)
  category       String                 @db.VarChar(60)
  description    String?                @db.VarChar(400)
  imageUrl       String?                @map("image_url") @db.VarChar(500)
  priceMinor     Int                    @map("price_minor")
  stockAvailable Int                    @map("stock_available")
  isActive       Boolean                @default(true) @map("is_active")
  createdAt      DateTime               @default(now()) @map("created_at") @db.Timestamptz(3)
  venue          Venue?                 @relation(fields: [venueId], references: [id], onDelete: SetNull, onUpdate: Restrict)
  event          Event?                 @relation(fields: [eventId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  orderAddons    CommercialOrderAddon[]

  @@index([eventId])
  @@index([venueId])
  @@map("food_products")
```

## Coupon

```prisma
id               String             @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  code             String             @unique @db.VarChar(40)
  title            String             @db.VarChar(140)
  description      String?            @db.VarChar(400)
  discountType     DiscountType       @map("discount_type")
  discountValue    Int                @map("discount_value")
  minOrderMinor    BigInt             @default(0) @map("min_order_minor")
  maxDiscountMinor BigInt?            @map("max_discount_minor")
  eventId          String?            @map("event_id") @db.Uuid
  category         String?            @db.VarChar(60)
  startsAt         DateTime           @map("starts_at") @db.Timestamptz(3)
  expiresAt        DateTime           @map("expires_at") @db.Timestamptz(3)
  usageLimit       Int?               @map("usage_limit")
  usedCount        Int                @default(0) @map("used_count")
  perUserLimit     Int                @default(1) @map("per_user_limit")
  isActive         Boolean            @default(true) @map("is_active")
  createdAt        DateTime           @default(now()) @map("created_at") @db.Timestamptz(3)
  event            Event?             @relation(fields: [eventId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  redemptions      CouponRedemption[]

  @@map("coupons")
```

## CommercialOrder

```prisma
id                  String                 @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId              String                 @map("user_id") @db.Uuid
  eventId             String                 @map("event_id") @db.Uuid
  holdId              String?                @map("hold_id") @db.Uuid
  bookingId           String?                @unique @map("booking_id") @db.Uuid
  idempotencyKey      String                 @map("idempotency_key") @db.VarChar(120)
  ticketQuantity      Int                    @map("ticket_quantity")
  seatSnapshot        Json                   @default("[]") @map("seat_snapshot")
  ticketSubtotalMinor BigInt                 @map("ticket_subtotal_minor")
  addonSubtotalMinor  BigInt                 @default(0) @map("addon_subtotal_minor")
  convenienceFeeMinor BigInt                 @default(0) @map("convenience_fee_minor")
  discountMinor       BigInt                 @default(0) @map("discount_minor")
  finalTotalMinor     BigInt                 @map("final_total_minor")
  couponCode          String?                @map("coupon_code") @db.VarChar(40)
  status              OrderStatus
  paymentStatus       PaymentStatus          @map("payment_status")
  createdAt           DateTime               @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt           DateTime               @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  user                User                   @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  event               Event                  @relation(fields: [eventId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  hold                SeatHold?              @relation(fields: [holdId], references: [id], onDelete: SetNull, onUpdate: Restrict)
  booking             Booking?               @relation(fields: [bookingId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  addons              CommercialOrderAddon[]
  couponRedemption    CouponRedemption?
  payment             Payment?

  @@unique([userId, idempotencyKey])
  @@index([eventId])
  @@index([userId, createdAt(sort: Desc)])
  @@map("commercial_orders")
```

## CommercialOrderAddon

```prisma
id             String          @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  orderId        String          @map("order_id") @db.Uuid
  productId      String          @map("product_id") @db.Uuid
  productName    String          @map("product_name") @db.VarChar(120)
  quantity       Int
  unitPriceMinor Int             @map("unit_price_minor")
  lineTotalMinor BigInt          @map("line_total_minor")
  stockRestored  Boolean         @default(false) @map("stock_restored")
  order          CommercialOrder @relation(fields: [orderId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  product        FoodProduct     @relation(fields: [productId], references: [id], onDelete: Restrict, onUpdate: Restrict)

  @@map("commercial_order_addons")
```

## CouponRedemption

```prisma
id            String          @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  couponId      String          @map("coupon_id") @db.Uuid
  userId        String          @map("user_id") @db.Uuid
  orderId       String          @unique @map("order_id") @db.Uuid
  discountMinor BigInt          @map("discount_minor")
  redeemedAt    DateTime        @default(now()) @map("redeemed_at") @db.Timestamptz(3)
  coupon        Coupon          @relation(fields: [couponId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  user          User            @relation(fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  order         CommercialOrder @relation(fields: [orderId], references: [id], onDelete: Cascade, onUpdate: Restrict)

  @@index([couponId, userId])
  @@map("coupon_redemptions")
```

## Payment

```prisma
id                String                @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  orderId           String                @unique @map("order_id") @db.Uuid
  provider          String                @db.VarChar(40)
  providerOrderId   String                @unique @map("provider_order_id") @db.VarChar(120)
  providerPaymentId String?               @unique @map("provider_payment_id") @db.VarChar(120)
  amountMinor       BigInt                @map("amount_minor")
  currency          String                @default("INR") @db.VarChar(3)
  status            PaymentStatus
  capturedAt        DateTime?             @map("captured_at") @db.Timestamptz(3)
  failureReason     String?               @map("failure_reason") @db.VarChar(240)
  createdAt         DateTime              @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt         DateTime              @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  order             CommercialOrder       @relation(fields: [orderId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  webhookEvents     PaymentWebhookEvent[]
  refunds           Refund[]

  @@map("payments")
```

## PaymentWebhookEvent

```prisma
id              String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  providerEventId String   @unique @map("provider_event_id") @db.VarChar(120)
  paymentId       String?  @map("payment_id") @db.Uuid
  eventType       String   @map("event_type") @db.VarChar(80)
  processedAt     DateTime @default(now()) @map("processed_at") @db.Timestamptz(3)
  payment         Payment? @relation(fields: [paymentId], references: [id], onDelete: SetNull, onUpdate: Restrict)

  @@map("payment_webhook_events")
```

## Refund

```prisma
id               String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  paymentId        String    @map("payment_id") @db.Uuid
  bookingId        String?   @map("booking_id") @db.Uuid
  amountMinor      BigInt    @map("amount_minor")
  status           String    @db.VarChar(40)
  reason           String?   @db.VarChar(240)
  providerRefundId String?   @map("provider_refund_id") @db.VarChar(120)
  createdAt        DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  completedAt      DateTime? @map("completed_at") @db.Timestamptz(3)
  payment          Payment   @relation(fields: [paymentId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  booking          Booking?  @relation(fields: [bookingId], references: [id], onDelete: SetNull, onUpdate: Restrict)

  @@map("refunds")
```

## IssuedTicket

```prisma
id            String          @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  bookingId     String          @map("booking_id") @db.Uuid
  eventId       String          @map("event_id") @db.Uuid
  userId        String          @map("user_id") @db.Uuid
  ticketCode    String          @unique @map("ticket_code") @db.VarChar(40)
  seatId        String?         @map("seat_id") @db.VarChar(40)
  seatClass     String          @default("standard") @map("seat_class") @db.VarChar(40)
  priceMinor    Int             @map("price_minor")
  status        String          @default("VALID") @db.VarChar(32)
  qrToken       String          @map("qr_token") @db.VarChar(240)
  checkedInAt   DateTime?       @map("checked_in_at") @db.Timestamptz(3)
  checkedInById String?         @map("checked_in_by_id") @db.Uuid
  createdAt     DateTime        @default(now()) @map("created_at") @db.Timestamptz(3)
  booking       Booking         @relation(fields: [bookingId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  event         Event           @relation(fields: [eventId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  user          User            @relation("TicketOwner", fields: [userId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  checkedInBy   User?           @relation("TicketScanner", fields: [checkedInById], references: [id], onDelete: SetNull, onUpdate: Restrict)
  checkIns      TicketCheckIn[]

  @@index([bookingId])
  @@index([eventId, status])
  @@map("issued_tickets")
```

## TicketCheckIn

```prisma
id          String       @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  ticketId    String       @map("ticket_id") @db.Uuid
  eventId     String       @map("event_id") @db.Uuid
  scannedById String       @map("scanned_by_id") @db.Uuid
  outcome     String       @db.VarChar(40)
  scannedAt   DateTime     @default(now()) @map("scanned_at") @db.Timestamptz(3)
  ticket      IssuedTicket @relation(fields: [ticketId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  event       Event        @relation(fields: [eventId], references: [id], onDelete: Restrict, onUpdate: Restrict)
  scannedBy   User         @relation(fields: [scannedById], references: [id], onDelete: Restrict, onUpdate: Restrict)

  @@index([eventId, scannedAt(sort: Desc)])
  @@map("ticket_check_ins")
```

## Review

```prisma
id               String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  eventId          String   @map("event_id") @db.Uuid
  userId           String   @map("user_id") @db.Uuid
  rating           Int
  comment          String   @db.VarChar(1000)
  verifiedBooking  Boolean  @default(false) @map("verified_booking")
  status           String   @default("PUBLISHED") @db.VarChar(32)
  reportedCount    Int      @default(0) @map("reported_count")
  moderationReason String?  @map("moderation_reason") @db.VarChar(240)
  createdAt        DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt        DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  event            Event    @relation(fields: [eventId], references: [id], onDelete: Cascade, onUpdate: Restrict)
  user             User     @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)

  @@unique([eventId, userId])
  @@map("reviews")
```

## Notification

```prisma
id        String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId    String    @map("user_id") @db.Uuid
  type      String    @db.VarChar(50)
  title     String    @db.VarChar(160)
  body      String    @db.VarChar(500)
  href      String?   @db.VarChar(200)
  readAt    DateTime? @map("read_at") @db.Timestamptz(3)
  dedupeKey String?   @unique @map("dedupe_key") @db.VarChar(160)
  createdAt DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)

  @@index([userId, createdAt(sort: Desc)])
  @@map("notifications")
```

## AuditLog

```prisma
id         String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  actorId    String?  @map("actor_id") @db.Uuid
  action     String   @db.VarChar(80)
  entityType String   @map("entity_type") @db.VarChar(60)
  entityId   String   @map("entity_id") @db.VarChar(80)
  outcome    String   @default("SUCCESS") @db.VarChar(32)
  summary    Json     @default("{
```

## OAuthIdentity

```prisma
id              String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId          String   @map("user_id") @db.Uuid
  provider        String   @db.VarChar(32)
  providerSubject String   @map("provider_subject") @db.VarChar(255)
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt       DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(3)
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade, onUpdate: Restrict)

  @@unique([provider, providerSubject])
  @@unique([userId, provider])
  @@index([userId])
  @@map("oauth_identities")
```

## OAuthChallenge

```prisma
id         String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  provider   String    @db.VarChar(32)
  nonceHash  String    @map("nonce_hash") @db.VarChar(128)
  expiresAt  DateTime  @map("expires_at") @db.Timestamptz(3)
  consumedAt DateTime? @map("consumed_at") @db.Timestamptz(3)
  createdAt  DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)

  @@index([expiresAt])
  @@map("oauth_challenges")
```

## Cardinality and integrity

A booking belongs to one customer and one performance. BookingSeat stores seat history, whereas EventSeat tracks the active assignment. Removing the active booking reference during cancellation does not erase the historical seat record. The schema also distinguishes a reusable VenueHall from the Event occurrence that sells inventory. See the [database design](DATABASE.md) for the aggregate capacity invariant.

## Implementation

- [schema.prisma](../apps/api/prisma/schema.prisma)

[Documentation index](README.md)
