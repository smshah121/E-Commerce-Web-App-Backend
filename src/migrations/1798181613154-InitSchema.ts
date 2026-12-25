import { MigrationInterface, QueryRunner } from "typeorm";

export class InitSchema1798181613154 implements MigrationInterface {
    name = 'InitSchema1798181613154'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."order_ordertype_enum" AS ENUM('b2c', 'b2b')`);
        await queryRunner.query(`ALTER TABLE "order" ADD "orderType" "public"."order_ordertype_enum" NOT NULL DEFAULT 'b2c'`);
        await queryRunner.query(`ALTER TABLE "product" ADD "isWholesaleAvailable" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "product" ADD "wholesalePrice" numeric(10,2)`);
        await queryRunner.query(`ALTER TABLE "product" ADD "minimumOrderQuantity" integer NOT NULL DEFAULT '1'`);
        await queryRunner.query(`CREATE TYPE "public"."seller_application_businesstype_enum" AS ENUM('brand', 'wholesaler', 'retailer')`);
        await queryRunner.query(`ALTER TABLE "seller_application" ADD "businessType" "public"."seller_application_businesstype_enum" NOT NULL DEFAULT 'retailer'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seller_application" DROP COLUMN "businessType"`);
        await queryRunner.query(`DROP TYPE "public"."seller_application_businesstype_enum"`);
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "minimumOrderQuantity"`);
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "wholesalePrice"`);
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "isWholesaleAvailable"`);
        await queryRunner.query(`ALTER TABLE "order" DROP COLUMN "orderType"`);
        await queryRunner.query(`DROP TYPE "public"."order_ordertype_enum"`);
    }

}
