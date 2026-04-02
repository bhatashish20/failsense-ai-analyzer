ALTER TABLE "ui_tests"."test_results" ADD COLUMN "end_time" timestamp;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD COLUMN "failure_summary" varchar(5000);--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD COLUMN "failure_root_cause" varchar(5000);--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" DROP COLUMN "duration";
ALTER TABLE "ui_tests"."test_results" DROP COLUMN "failure_message";