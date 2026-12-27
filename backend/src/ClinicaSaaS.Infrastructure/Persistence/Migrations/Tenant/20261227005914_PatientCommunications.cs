using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClinicaSaaS.Infrastructure.Persistence.Migrations.Tenant
{
    /// <inheritdoc />
    public partial class PatientCommunications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "VerifiedEmail",
                table: "Users",
                type: "character varying(254)",
                maxLength: 254,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "WhatsAppAcceptedAt",
                table: "Users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WhatsAppNoticeVersion",
                table: "Users",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WhatsAppPhone",
                table: "Users",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "WhatsAppAttempts",
                table: "Appointments",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "WhatsAppConfirmedStart",
                table: "Appointments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "WhatsAppRemindedStart",
                table: "Appointments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "WhatsAppRetryAt",
                table: "Appointments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "EmailChallenges",
                columns: table => new
                {
                    DestinationKey = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Proof = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    WindowStart = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    SentAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Sends = table.Column<int>(type: "integer", nullable: false),
                    Attempts = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EmailChallenges", x => x.DestinationKey);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Users_VerifiedEmail",
                table: "Users",
                column: "VerifiedEmail",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_EmailChallenges_SentAt",
                table: "EmailChallenges",
                column: "SentAt");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "EmailChallenges");

            migrationBuilder.DropIndex(
                name: "IX_Users_VerifiedEmail",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "VerifiedEmail",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "WhatsAppAcceptedAt",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "WhatsAppNoticeVersion",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "WhatsAppPhone",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "WhatsAppAttempts",
                table: "Appointments");

            migrationBuilder.DropColumn(
                name: "WhatsAppConfirmedStart",
                table: "Appointments");

            migrationBuilder.DropColumn(
                name: "WhatsAppRemindedStart",
                table: "Appointments");

            migrationBuilder.DropColumn(
                name: "WhatsAppRetryAt",
                table: "Appointments");
        }
    }
}
