using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClinicaSaaS.Infrastructure.Persistence.Migrations.Tenant
{
    /// <inheritdoc />
    public partial class RequireClinicController : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ControllerAddress",
                table: "ClinicSettings",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ControllerEmail",
                table: "ClinicSettings",
                type: "character varying(254)",
                maxLength: 254,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ControllerLocality",
                table: "ClinicSettings",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ControllerName",
                table: "ClinicSettings",
                type: "character varying(160)",
                maxLength: 160,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ControllerProvince",
                table: "ClinicSettings",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ControllerRevision",
                table: "ClinicSettings",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "ControllerTaxId",
                table: "ClinicSettings",
                type: "character varying(11)",
                maxLength: 11,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ControllerAddress",
                table: "ClinicSettings");

            migrationBuilder.DropColumn(
                name: "ControllerEmail",
                table: "ClinicSettings");

            migrationBuilder.DropColumn(
                name: "ControllerLocality",
                table: "ClinicSettings");

            migrationBuilder.DropColumn(
                name: "ControllerName",
                table: "ClinicSettings");

            migrationBuilder.DropColumn(
                name: "ControllerProvince",
                table: "ClinicSettings");

            migrationBuilder.DropColumn(
                name: "ControllerRevision",
                table: "ClinicSettings");

            migrationBuilder.DropColumn(
                name: "ControllerTaxId",
                table: "ClinicSettings");
        }
    }
}
