ALTER TABLE "ui_tests"."test_results" ADD COLUMN "assigned_to" varchar(100);--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD COLUMN "mark_as_reviewed" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD COLUMN "root_cause" varchar(100);