ALTER TABLE "ui_tests"."test_info" ADD COLUMN "total_steps" integer;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD COLUMN "step_completed" integer;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD COLUMN "total_steps" integer;