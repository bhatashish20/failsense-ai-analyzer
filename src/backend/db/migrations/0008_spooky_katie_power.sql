ALTER TABLE "ui_tests"."scheduled_runs" ADD COLUMN "include_paths" jsonb;--> statement-breakpoint
ALTER TABLE "ui_tests"."scheduled_runs" ADD COLUMN "exclude_paths" jsonb;--> statement-breakpoint
ALTER TABLE "ui_tests"."scheduled_runs" DROP COLUMN "test_uids";