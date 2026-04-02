ALTER TABLE "ui_tests"."test_batches" ADD COLUMN "concurrency_limit" integer;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD COLUMN "dispatched_at" timestamp;
