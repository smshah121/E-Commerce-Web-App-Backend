import { MigrationInterface, QueryRunner } from "typeorm";

export class InitSchema1798362803298 implements MigrationInterface {
    name = 'InitSchema1798362803298'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."product_category_enum" AS ENUM('personal_audio', 'smart_wearables', 'speakers', 'power_and_charging', 'mobile_accessories', 'computer_accessories', 'other')`);
        await queryRunner.query(`ALTER TABLE "product" ADD "category" "public"."product_category_enum" NOT NULL DEFAULT 'other'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "product" DROP COLUMN "category"`);
        await queryRunner.query(`DROP TYPE "public"."product_category_enum"`);
    }

}
