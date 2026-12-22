import { pgTable, index, foreignKey, unique, check, bigint, varchar, integer, date, smallint, time, text, timestamp, uniqueIndex, boolean, interval, pgSequence } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"


export const authGroupIdSeq = pgSequence("auth_group_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "2147483647", cache: "1", cycle: false })
export const authGroupPermissionsIdSeq = pgSequence("auth_group_permissions_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })
export const authPermissionIdSeq = pgSequence("auth_permission_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "2147483647", cache: "1", cycle: false })
export const authUserGroupsIdSeq = pgSequence("auth_user_groups_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })
export const authUserUserPermissionsIdSeq = pgSequence("auth_user_user_permissions_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })
export const djangoAdminLogIdSeq = pgSequence("django_admin_log_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "2147483647", cache: "1", cycle: false })
export const djangoContentTypeIdSeq = pgSequence("django_content_type_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "2147483647", cache: "1", cycle: false })
export const djangoMigrationsIdSeq = pgSequence("django_migrations_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })
export const trackerFocussprintIdSeq = pgSequence("tracker_focussprint_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })
export const trackerSavedfilterIdSeq = pgSequence("tracker_savedfilter_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })
export const trackerTagIdSeq = pgSequence("tracker_tag_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })
export const trackerUseritemTagsIdSeq = pgSequence("tracker_useritem_tags_id_seq", {  startWith: "1", increment: "1", minValue: "1", maxValue: "9223372036854775807", cache: "1", cycle: false })

export const trackerProfile = pgTable("tracker_profile", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tracker_profile_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	dateFormat: varchar("date_format", { length: 32 }).notNull(),
	userId: integer("user_id").notNull(),
	timezone: varchar({ length: 32 }).notNull(),
	theme: varchar({ length: 16 }).notNull(),
	timeDashboardMode: varchar("time_dashboard_mode", { length: 16 }).notNull(),
	timeDashboardWindowKey: varchar("time_dashboard_window_key", { length: 32 }).notNull(),
	timeDashboardRangeStart: date("time_dashboard_range_start"),
	timeDashboardRangeEnd: date("time_dashboard_range_end"),
	timeDashboardExpandDepth: smallint("time_dashboard_expand_depth").notNull(),
	timeDashboardSortDir: varchar("time_dashboard_sort_dir", { length: 4 }).notNull(),
	timeDashboardDayCutoff: time("time_dashboard_day_cutoff").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	timeDefaultLayoutId: bigint("time_default_layout_id", { mode: "number" }),
	focusDefaultOverflowSoftCapMinutes: integer("focus_default_overflow_soft_cap_minutes").notNull(),
	focusDefaultTargetMinutes: integer("focus_default_target_minutes").notNull(),
	timeDashboardDayFrom: time("time_dashboard_day_from").default('08:00:00').notNull(),
}, (table) => [
	index("tracker_profile_time_default_layout_id_523b3d4a").using("btree", table.timeDefaultLayoutId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.timeDefaultLayoutId],
			foreignColumns: [trackerTimelayout.id],
			name: "tracker_profile_time_default_layout__523b3d4a_fk_tracker_t"
		}),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [authUser.id],
			name: "tracker_profile_user_id_2bd0383b_fk_auth_user_id"
		}),
	unique("tracker_profile_user_id_key").on(table.userId),
	check("tracker_profile_focus_default_overflow_soft_cap_minutes_check", sql`focus_default_overflow_soft_cap_minutes >= 0`),
	check("tracker_profile_focus_default_target_minutes_check", sql`focus_default_target_minutes >= 0`),
	check("tracker_profile_time_dashboard_expand_depth_check", sql`time_dashboard_expand_depth >= 0`),
]);

export const djangoSession = pgTable("django_session", {
	sessionKey: varchar("session_key", { length: 40 }).primaryKey().notNull(),
	sessionData: text("session_data").notNull(),
	expireDate: timestamp("expire_date", { withTimezone: true, mode: 'string' }).notNull(),
}, (table) => [
	index("django_session_expire_date_a5c62663").using("btree", table.expireDate.asc().nullsLast().op("timestamptz_ops")),
	index("django_session_session_key_c0390e0f_like").using("btree", table.sessionKey.asc().nullsLast().op("varchar_pattern_ops")),
]);

export const trackerItem = pgTable("tracker_item", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tracker_item_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	title: varchar({ length: 255 }).notNull(),
	mediaType: varchar("media_type", { length: 20 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).notNull(),
}, (table) => [
	uniqueIndex("uniq_item_lower_title_media_type").using("btree", sql`lower((title)::text)`, sql`media_type`),
]);

export const authUser = pgTable("auth_user", {
	id: integer().primaryKey().generatedByDefaultAsIdentity({ name: "auth_user_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	password: varchar({ length: 128 }).notNull(),
	lastLogin: timestamp("last_login", { withTimezone: true, mode: 'string' }),
	isSuperuser: boolean("is_superuser").notNull(),
	username: varchar({ length: 150 }).notNull(),
	firstName: varchar("first_name", { length: 150 }).notNull(),
	lastName: varchar("last_name", { length: 150 }).notNull(),
	email: varchar({ length: 254 }).notNull(),
	isStaff: boolean("is_staff").notNull(),
	isActive: boolean("is_active").notNull(),
	dateJoined: timestamp("date_joined", { withTimezone: true, mode: 'string' }).notNull(),
}, (table) => [
	index("auth_user_username_6821ab7c_like").using("btree", table.username.asc().nullsLast().op("varchar_pattern_ops")),
	unique("auth_user_username_key").on(table.username),
]);

export const trackerTimebucket = pgTable("tracker_timebucket", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tracker_timebucket_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 64 }).notNull(),
	order: smallint().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	parentId: bigint("parent_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	layoutId: bigint("layout_id", { mode: "number" }).notNull(),
	openInToday: boolean("open_in_today").default(false).notNull(),
}, (table) => [
	index("tracker_timebucket_layout_id_abe5a044").using("btree", table.layoutId.asc().nullsLast().op("int8_ops")),
	index("tracker_timebucket_parent_id_9b3e3c44").using("btree", table.parentId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.layoutId],
			foreignColumns: [trackerTimelayout.id],
			name: "tracker_timebucket_layout_id_abe5a044_fk_tracker_timelayout_id"
		}),
	foreignKey({
			columns: [table.parentId],
			foreignColumns: [table.id],
			name: "tracker_timebucket_parent_id_9b3e3c44_fk_tracker_timebucket_id"
		}),
	unique("tracker_timebucket_layout_id_parent_id_name_4490fe22_uniq").on(table.name, table.parentId, table.layoutId),
	check("tracker_timebucket_order_check", sql`"order" >= 0`),
]);

export const trackerTimebucketassignment = pgTable("tracker_timebucketassignment", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tracker_timebucketassignment_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	bucketId: bigint("bucket_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userItemId: bigint("user_item_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	layoutId: bigint("layout_id", { mode: "number" }).notNull(),
	assignmentMode: varchar("assignment_mode", { length: 16 }).notNull(),
}, (table) => [
	index("tracker_timebucketassignment_bucket_id_9804a1af").using("btree", table.bucketId.asc().nullsLast().op("int8_ops")),
	index("tracker_timebucketassignment_layout_id_31356312").using("btree", table.layoutId.asc().nullsLast().op("int8_ops")),
	index("tracker_timebucketassignment_user_item_id_db40d398").using("btree", table.userItemId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.userItemId],
			foreignColumns: [trackerUseritem.id],
			name: "tracker_timebucketas_user_item_id_db40d398_fk_tracker_u"
		}),
	foreignKey({
			columns: [table.bucketId],
			foreignColumns: [trackerTimebucket.id],
			name: "tracker_timebucketas_bucket_id_9804a1af_fk_tracker_t"
		}),
	foreignKey({
			columns: [table.layoutId],
			foreignColumns: [trackerTimelayout.id],
			name: "tracker_timebucketas_layout_id_31356312_fk_tracker_t"
		}),
	unique("tracker_timebucketassign_layout_id_user_item_id_cbb16663_uniq").on(table.userItemId, table.layoutId),
]);

export const trackerUseritemhistory = pgTable("tracker_useritemhistory", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tracker_useritemhistory_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	happenedAt: timestamp("happened_at", { withTimezone: true, mode: 'string' }).notNull(),
	eventType: varchar("event_type", { length: 20 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	userItemId: bigint("user_item_id", { mode: "number" }).notNull(),
	duration: interval(),
	endedAt: timestamp("ended_at", { withTimezone: true, mode: 'string' }),
	startedAt: timestamp("started_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("tracker_useritemhistory_user_item_id_d13ed489").using("btree", table.userItemId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.userItemId],
			foreignColumns: [trackerUseritem.id],
			name: "tracker_useritemhist_user_item_id_d13ed489_fk_tracker_u"
		}),
]);

export const trackerTimelayout = pgTable("tracker_timelayout", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tracker_timelayout_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: varchar({ length: 64 }).notNull(),
	description: text().notNull(),
	order: smallint().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	userId: integer("user_id").notNull(),
	openInToday: boolean("open_in_today").default(false).notNull(),
}, (table) => [
	index("tracker_timelayout_user_id_3cb714bd").using("btree", table.userId.asc().nullsLast().op("int4_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [authUser.id],
			name: "tracker_timelayout_user_id_3cb714bd_fk_auth_user_id"
		}),
	unique("tracker_timelayout_user_id_name_7e9f9338_uniq").on(table.name, table.userId),
	check("tracker_timelayout_order_check", sql`"order" >= 0`),
]);

export const trackerUseritem = pgTable("tracker_useritem", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "tracker_useritem_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	isProject: boolean("is_project").notNull(),
	titleOverride: varchar("title_override", { length: 255 }),
	shelf: varchar({ length: 20 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).notNull(),
	createdById: integer("created_by_id"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	itemId: bigint("item_id", { mode: "number" }),
	userId: integer("user_id").notNull(),
	tier: smallint().notNull(),
	timerStartedAt: timestamp("timer_started_at", { withTimezone: true, mode: 'string' }),
	isPinned: boolean("is_pinned").notNull(),
	isRedoing: boolean("is_redoing").notNull(),
	isEndless: boolean("is_endless").notNull(),
}, (table) => [
	index("tracker_useritem_created_by_id_d174c9c3").using("btree", table.createdById.asc().nullsLast().op("int4_ops")),
	index("tracker_useritem_item_id_037d58c3").using("btree", table.itemId.asc().nullsLast().op("int8_ops")),
	index("tracker_useritem_tier_51d8d26f").using("btree", table.tier.asc().nullsLast().op("int2_ops")),
	index("tracker_useritem_user_id_1f4d0136").using("btree", table.userId.asc().nullsLast().op("int4_ops")),
	foreignKey({
			columns: [table.createdById],
			foreignColumns: [authUser.id],
			name: "tracker_useritem_created_by_id_d174c9c3_fk_auth_user_id"
		}),
	foreignKey({
			columns: [table.itemId],
			foreignColumns: [trackerItem.id],
			name: "tracker_useritem_item_id_037d58c3_fk_tracker_item_id"
		}),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [authUser.id],
			name: "tracker_useritem_user_id_1f4d0136_fk_auth_user_id"
		}),
	check("tracker_useritem_tier_check", sql`tier >= 0`),
]);
