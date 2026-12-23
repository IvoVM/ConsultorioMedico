using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ClinicaSaaS.Infrastructure.Persistence.Migrations.Tenant
{
    /// <inheritdoc />
    public partial class PatientLinkAndCareWindow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "TreatmentEndedAt",
                table: "Encounters",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "TreatmentThrough",
                table: "Encounters",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ActivationUserId",
                table: "Clients",
                type: "uuid",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "TreatmentEndedAt",
                table: "Encounters");

            migrationBuilder.DropColumn(
                name: "TreatmentThrough",
                table: "Encounters");

            migrationBuilder.DropColumn(
                name: "ActivationUserId",
                table: "Clients");
        }
    }
}
