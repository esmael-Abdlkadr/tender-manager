CREATE TABLE "contract_search" (
	"keyword" text NOT NULL,
	"maximum_pounds" integer NOT NULL,
	"since" date NOT NULL,
	"until" date NOT NULL,
	"contracts" jsonb NOT NULL,
	"total" integer NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	CONSTRAINT "contract_search_keyword_maximum_pounds_since_until_pk" PRIMARY KEY("keyword","maximum_pounds","since","until")
);
