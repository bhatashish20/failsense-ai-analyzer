CREATE TABLE "products" (
	"name" varchar(100) NOT NULL,
	"slug_1" varchar(100),
	"slug_2" varchar(100),
	"manager_uid" uuid,
	"uid" uuid PRIMARY KEY DEFAULT uuid_generate_v4() NOT NULL
);
--> statement-breakpoint
DROP TABLE "verticals" CASCADE;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_manager_uid_fkey" FOREIGN KEY ("manager_uid") REFERENCES "public"."managers"("uid") ON DELETE set null ON UPDATE no action;