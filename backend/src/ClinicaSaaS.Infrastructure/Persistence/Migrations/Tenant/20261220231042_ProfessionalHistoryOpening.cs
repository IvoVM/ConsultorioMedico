using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClinicaSaaS.Infrastructure.Persistence.Migrations.Tenant
{
    /// <inheritdoc />
    public partial class ProfessionalHistoryOpening : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PendingDocument",
                table: "Users",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "HistoryNumber",
                table: "Clients",
                type: "integer",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "integer",
                oldDefaultValueSql: "nextval('\"HistoryNumbers\"')");

            migrationBuilder.AddColumn<int>(
                name: "ActivationAttempts",
                table: "Clients",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ActivationExpiresAt",
                table: "Clients",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ActivationHash",
                table: "Clients",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "HistoryOpenedAt",
                table: "Clients",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "HistoryOpenedBy",
                table: "Clients",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "IdentityVerifiedAt",
                table: "Clients",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "IdentityVerifiedBy",
                table: "Clients",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RequestedById",
                table: "BookingRequests",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_PendingDocument",
                table: "Users",
                column: "PendingDocument",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BookingRequests_RequestedById",
                table: "BookingRequests",
                column: "RequestedById");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Users_PendingDocument",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_BookingRequests_RequestedById",
                table: "BookingRequests");

            migrationBuilder.DropColumn(
                name: "PendingDocument",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "ActivationAttempts",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "ActivationExpiresAt",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "ActivationHash",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "HistoryOpenedAt",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "HistoryOpenedBy",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "IdentityVerifiedAt",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "IdentityVerifiedBy",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "RequestedById",
                table: "BookingRequests");

            migrationBuilder.AlterColumn<int>(
                name: "HistoryNumber",
                table: "Clients",
                type: "integer",
                nullable: false,
                defaultValueSql: "nextval('\"HistoryNumbers\"')",
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);
        }
    }
}
