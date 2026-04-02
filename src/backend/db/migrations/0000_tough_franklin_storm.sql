-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
--> statement-breakpoint
CREATE SCHEMA "ui_tests";
--> statement-breakpoint
CREATE TABLE "labels" (
	"name" varchar(100) NOT NULL,
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	CONSTRAINT "labels_name_key" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "ui_test_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"time_of_test_run" timestamp,
	"environment" varchar(30),
	"type_of_run" varchar(30),
	"test_suite" varchar(240),
	"test_sub_suite" varchar(240),
	"test_product" varchar(240),
	"test_class" varchar(240),
	"test_name" varchar(300),
	"test_level" varchar(30),
	"data_interaction" varchar(30),
	"has_data_or_environment_test_blocker" boolean,
	"test_blocker_ticket_creation_date" timestamp,
	"test_blocker_ticket_url" varchar(1000),
	"duration" numeric,
	"passed" boolean,
	"final_attempt" boolean,
	"failed_method_class" varchar(300),
	"failed_method" varchar(300),
	"failure_message" varchar(600),
	"failure_screenshot" varchar(1000),
	"expected_screenshot" varchar(1000),
	"test_log" varchar(1000),
	"url_at_time_of_failure" varchar(1000),
	"thread_count_methods" integer,
	"fork_count" integer,
	"batch_time" timestamp,
	"html_snapshot" varchar(1000),
	"assigned_to" varchar,
	"root_cause" varchar,
	"mark_as_reviewed" boolean DEFAULT false,
	"sdet_task" varchar,
	"r_and_d_task" varchar,
	"notes" text,
	"manager" varchar,
	"sdet_task_status" varchar,
	"r_and_d_task_status" varchar,
	"custom_exception" varchar(300),
	"logged_in_user" varchar
);
--> statement-breakpoint
CREATE TABLE "ui_tests"."test_info" (
	"uid" varchar(100) PRIMARY KEY NOT NULL,
	"test_name" varchar(300) NOT NULL,
	"description" varchar(1000),
	"suite" varchar(100),
	"component" varchar(100),
	"product" varchar(100),
	"created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verticals" (
	"name" varchar(100) NOT NULL,
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "managers" (
	"name" varchar(100) NOT NULL,
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_of_action" (
	"name" varchar(200) NOT NULL,
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ui_test_info" (
	"id" serial PRIMARY KEY NOT NULL,
	"client" varchar(60),
	"test_suite" varchar(240),
	"test_sub_suite" varchar(240),
	"test_product" varchar(240),
	"test_class" varchar(240),
	"test_name" varchar(300),
	"is_ignored" boolean,
	"test_description" varchar(600),
	"manual_test_ids" varchar(120),
	"test_level" varchar(30),
	"data_interaction" varchar(30),
	"is_whitelisted" boolean,
	"runs_in_production" boolean,
	"has_data_or_environment_test_blocker" boolean,
	"test_blocker_ticket_creation_date" timestamp,
	"test_blocker_ticket_url" varchar(1000),
	"executive_focus_description" varchar(120),
	"executive_focus_initial_release" varchar(60),
	"executive_focus_latest_release" varchar(60),
	"created_at" timestamp,
	"whitelisted_at" timestamp,
	"verticals" varchar(300),
	"manager_name" varchar,
	CONSTRAINT "ui_test_info_test_name_key" UNIQUE("test_name")
);
--> statement-breakpoint
CREATE TABLE "api_test_info" (
	"id" serial PRIMARY KEY NOT NULL,
	"client" varchar(60),
	"test_file_name" varchar(60),
	"test_name" varchar(300),
	"is_ignored" boolean,
	"data_interaction" varchar(30),
	"runs_in_production" boolean,
	"created_at" timestamp,
	"test_description" varchar(600),
	"test_level" varchar(30),
	CONSTRAINT "api_test_info_test_name_key" UNIQUE("test_name")
);
--> statement-breakpoint
CREATE TABLE "api_test_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_time" timestamp,
	"environment" varchar(30),
	"type_of_run" varchar(30),
	"test_file_name" varchar(120),
	"test_name" varchar(300),
	"time_of_test_run" timestamp,
	"time_of_test_run_epoch" numeric,
	"duration" numeric,
	"passed" boolean,
	"failure_message" varchar(300),
	"endpoint" varchar(300),
	"request_payload" varchar(1200),
	"response_status_code" integer,
	"response_body" varchar(6000),
	"final_attempt" boolean,
	"assigned_to" varchar,
	"root_cause" varchar,
	"mark_as_reviewed" boolean DEFAULT false,
	"sdet_task" varchar,
	"r_and_d_task" varchar,
	"notes" text,
	"manager" varchar,
	"sdet_task_status" varchar,
	"r_and_d_task_status" varchar
);
--> statement-breakpoint
CREATE TABLE "ui_tests"."failure_groupings" (
	"description" varchar(500) NOT NULL,
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ui_tests"."test_batches" (
	"start_time" timestamp NOT NULL,
	"environment" varchar(50),
	"type_of_run" varchar(50),
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"test_count" integer DEFAULT 0,
	"branch" varchar(200)
);
--> statement-breakpoint
CREATE TABLE "ui_tests"."test_results" (
	"test_uid" varchar(100) NOT NULL,
	"start_time" timestamp,
	"duration" numeric,
	"passed" boolean,
	"failure_message" varchar(1000),
	"momentic_url" varchar(500),
	"trace_url" varchar(500),
	"video_url" varchar(500),
	"sdet_task" varchar(100),
	"sdet_task_status" varchar(100),
	"r_and_d_task" varchar(100),
	"r_and_d_task_status" varchar(100),
	"notes" text,
	"manager_uid" uuid,
	"batch_uid" uuid,
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL,
	"queued_time" timestamp
);
--> statement-breakpoint
CREATE TABLE "ui_tests"."test_labels" (
	"test_uid" varchar(100) NOT NULL,
	"label_uid" uuid NOT NULL,
	CONSTRAINT "test_labels_pkey" PRIMARY KEY("test_uid","label_uid")
);
--> statement-breakpoint
CREATE TABLE "ui_tests"."test_results_failure_groupings" (
	"failure_grouping_uid" uuid NOT NULL,
	"test_result_uid" uuid NOT NULL,
	CONSTRAINT "test_results_failure_groupings_pkey" PRIMARY KEY("failure_grouping_uid","test_result_uid")
);
--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD CONSTRAINT "test_results_test_uid_fkey" FOREIGN KEY ("test_uid") REFERENCES "ui_tests"."test_info"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD CONSTRAINT "test_results_manager_uid_fkey" FOREIGN KEY ("manager_uid") REFERENCES "public"."managers"("uid") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD CONSTRAINT "test_results_batch_uid_fkey" FOREIGN KEY ("batch_uid") REFERENCES "ui_tests"."test_batches"("uid") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_labels" ADD CONSTRAINT "test_labels_test_uid_fkey" FOREIGN KEY ("test_uid") REFERENCES "ui_tests"."test_info"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_labels" ADD CONSTRAINT "test_labels_label_uid_fkey" FOREIGN KEY ("label_uid") REFERENCES "public"."labels"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results_failure_groupings" ADD CONSTRAINT "test_results_failure_groupings_failure_grouping_uid_fkey" FOREIGN KEY ("failure_grouping_uid") REFERENCES "ui_tests"."failure_groupings"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results_failure_groupings" ADD CONSTRAINT "test_results_failure_groupings_test_result_uid_fkey" FOREIGN KEY ("test_result_uid") REFERENCES "ui_tests"."test_results"("uid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ui_test_results_batch_time_index" ON "ui_test_results" USING btree ("batch_time" timestamp_ops);--> statement-breakpoint
CREATE INDEX "ui_test_results_final_attempt_index" ON "ui_test_results" USING btree ("final_attempt" bool_ops);--> statement-breakpoint
CREATE INDEX "ui_test_results_passed_index" ON "ui_test_results" USING btree ("passed" bool_ops);--> statement-breakpoint
CREATE INDEX "ui_test_results_test_name_time_of_test_run_index" ON "ui_test_results" USING btree ("test_name" text_ops,"time_of_test_run" timestamp_ops);--> statement-breakpoint
CREATE INDEX "ui_test_results_type_of_run_index" ON "ui_test_results" USING btree ("type_of_run" text_ops);--> statement-breakpoint
CREATE INDEX "test_info_active_index" ON "ui_tests"."test_info" USING btree ("active" bool_ops);--> statement-breakpoint
CREATE INDEX "test_info_product_index" ON "ui_tests"."test_info" USING btree ("product" text_ops);--> statement-breakpoint
CREATE INDEX "test_info_suite_index" ON "ui_tests"."test_info" USING btree ("suite" text_ops);--> statement-breakpoint
CREATE INDEX "test_info_test_name_index" ON "ui_tests"."test_info" USING btree ("test_name" text_ops);--> statement-breakpoint
CREATE INDEX "ui_test_info_is_whitelisted_index" ON "ui_test_info" USING btree ("is_whitelisted" bool_ops);--> statement-breakpoint
CREATE INDEX "ui_test_info_test_name_index" ON "ui_test_info" USING btree ("test_name" text_ops);--> statement-breakpoint
CREATE INDEX "ui_test_info_test_product_index" ON "ui_test_info" USING btree ("test_product" text_ops);--> statement-breakpoint
CREATE INDEX "ui_test_info_test_sub_suite_index" ON "ui_test_info" USING btree ("test_sub_suite" text_ops);--> statement-breakpoint
CREATE INDEX "ui_test_info_test_suite_index" ON "ui_test_info" USING btree ("test_suite" text_ops);--> statement-breakpoint
CREATE INDEX "api_test_info_test_name_index" ON "api_test_info" USING btree ("test_name" text_ops);--> statement-breakpoint
CREATE INDEX "api_test_results_batch_time_index" ON "api_test_results" USING btree ("batch_time" timestamp_ops);--> statement-breakpoint
CREATE INDEX "api_test_results_passed_index" ON "api_test_results" USING btree ("passed" bool_ops);--> statement-breakpoint
CREATE INDEX "api_test_results_test_name_time_of_test_run_index" ON "api_test_results" USING btree ("test_name" text_ops,"time_of_test_run" timestamp_ops);--> statement-breakpoint
CREATE INDEX "api_test_results_type_of_run_index" ON "api_test_results" USING btree ("type_of_run" text_ops);--> statement-breakpoint
CREATE INDEX "test_batches_branch_index" ON "ui_tests"."test_batches" USING btree ("branch" text_ops);--> statement-breakpoint
CREATE INDEX "test_batches_environment_index" ON "ui_tests"."test_batches" USING btree ("environment" text_ops);--> statement-breakpoint
CREATE INDEX "test_batches_start_time_index" ON "ui_tests"."test_batches" USING btree ("start_time" timestamp_ops);--> statement-breakpoint
CREATE INDEX "test_batches_test_count_index" ON "ui_tests"."test_batches" USING btree ("test_count" int4_ops);--> statement-breakpoint
CREATE INDEX "test_results_passed_index" ON "ui_tests"."test_results" USING btree ("passed" bool_ops);--> statement-breakpoint
CREATE INDEX "test_results_queued_time_index" ON "ui_tests"."test_results" USING btree ("queued_time" timestamp_ops);--> statement-breakpoint
CREATE INDEX "test_results_start_time_index" ON "ui_tests"."test_results" USING btree ("start_time" timestamp_ops);--> statement-breakpoint
CREATE INDEX "test_results_test_uid_index" ON "ui_tests"."test_results" USING btree ("test_uid" text_ops);--> statement-breakpoint
CREATE INDEX "test_labels_test_uid_index" ON "ui_tests"."test_labels" USING btree ("test_uid" text_ops);
