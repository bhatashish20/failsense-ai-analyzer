-- Drop foreign key constraints first
ALTER TABLE "ui_tests"."test_results" DROP CONSTRAINT IF EXISTS "test_results_test_uid_fkey";--> statement-breakpoint
ALTER TABLE "ui_tests"."test_labels" DROP CONSTRAINT IF EXISTS "test_labels_test_uid_fkey";--> statement-breakpoint

-- Drop and recreate uid column in test_info
ALTER TABLE "ui_tests"."test_info" DROP COLUMN "uid";--> statement-breakpoint
ALTER TABLE "ui_tests"."test_info" ADD COLUMN "uid" uuid DEFAULT uuid_generate_v4() PRIMARY KEY NOT NULL;--> statement-breakpoint

-- Drop and recreate test_uid column in test_results
ALTER TABLE "ui_tests"."test_results" DROP COLUMN "test_uid";--> statement-breakpoint
ALTER TABLE "ui_tests"."test_results" ADD COLUMN "test_uid" uuid NOT NULL;--> statement-breakpoint

-- Drop and recreate test_uid column in test_labels
ALTER TABLE "ui_tests"."test_labels" DROP COLUMN "test_uid";--> statement-breakpoint
ALTER TABLE "ui_tests"."test_labels" ADD COLUMN "test_uid" uuid NOT NULL;--> statement-breakpoint

-- Add new columns to test_info
ALTER TABLE "ui_tests"."test_info" ADD COLUMN "momentic_uid" varchar(100) NOT NULL;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_info" ADD COLUMN "branch" varchar(5000) NOT NULL;--> statement-breakpoint

-- Create indexes
CREATE INDEX "test_info_momentic_uid_index" ON "ui_tests"."test_info" USING btree ("momentic_uid" text_ops);--> statement-breakpoint
CREATE INDEX "test_info_branch_index" ON "ui_tests"."test_info" USING btree ("branch" text_ops);--> statement-breakpoint

-- Recreate foreign key constraints
ALTER TABLE "ui_tests"."test_results" ADD CONSTRAINT "test_results_test_uid_fkey" FOREIGN KEY ("test_uid") REFERENCES "ui_tests"."test_info"("uid") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "ui_tests"."test_labels" ADD CONSTRAINT "test_labels_test_uid_fkey" FOREIGN KEY ("test_uid") REFERENCES "ui_tests"."test_info"("uid") ON DELETE CASCADE;
