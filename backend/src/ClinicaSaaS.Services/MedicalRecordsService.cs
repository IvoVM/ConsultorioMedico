using System.Globalization;
using System.Text;
using ClinicaSaaS.Services.MappingExtensions;
using ClinicaSaaS.Services.Utilities;
using ClinicaSaaS.Domain;
using ClinicaSaaS.Domain.QueryViews;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace ClinicaSaaS.Services;

public class MedicalRecordsService(
    IMedicalRecordStore records,
    IClientStore clients,
    ITenantUserStore users,
    ICurrentUser currentUser,
    IAuditStore audit,
    IUnitOfWork unitOfWork,
    IValidator<SaveMedicalRecordCommand> validator,
    IValidator<CreatePatientCommand> createValidator,
    PrivacyService privacy,
    TimeProvider clock)
{
    public Task<CreatedPatientDto> CreateAsync(CreatePatientCommand command, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            var result = await createValidator.ValidateAsync(command, ct);
            if (!result.IsValid)
                throw new ValidationException(result.Errors);

            var document = DocumentRules.Normalize(command.DocumentNumber);
            if (!DocumentRules.IsValid(document))
                throw new BusinessRuleException("El documento no es válido.");
            PrivacyService.RequireInformed(command.PatientInformed);
            var hasContact = Clean(command.EmergencyContact) is not null || PhoneRules.Optional(command.EmergencyPhone) is not null;
            if (hasContact)
                PrivacyService.RequireContactAgreed(command.EmergencyContactAgreed);
            var email = AccountEmail.ForPatient(document);
            if (await clients.Clients.AnyAsync(c => c.DocumentNumber.ToLower() == document.ToLower(), ct))
                throw new ConflictException("Ya hay un paciente con ese documento.");
            if (await users.FindByEmailAsync(email, ct) is not null)
                throw new ConflictException("Ya hay una cuenta con ese documento.");

            var password = TemporaryPassword.Generate();
            var account = await users.CreateAsync(
                email,
                password,
                command.FirstName.Trim(),
                command.LastName.Trim(),
                TenantRole.Patient,
                true,
                ct);
            await users.SetPendingDocumentAsync(account.Id, document, PhoneRules.Require(command.Phone), ct);
            var client = await clients.AddAsync(new Client
            {
                Id = Guid.NewGuid(),
                FirstName = command.FirstName.Trim(),
                LastName = command.LastName.Trim(),
                DocumentNumber = document,
                BirthDate = command.BirthDate,
                Phone = PhoneRules.Require(command.Phone)
            }, ct);

            var record = new MedicalRecord
            {
                Id = Guid.NewGuid(),
                ClientId = client.Id,
                HealthInsurance = Clean(command.HealthInsurance),
                MemberNumber = Clean(command.MemberNumber),
                EmergencyContact = Clean(command.EmergencyContact),
                EmergencyPhone = PhoneRules.Optional(command.EmergencyPhone),
                EmergencyContactAgreedAt = hasContact ? clock.GetUtcNow() : null,
                UpdatedAt = clock.GetUtcNow(),
                UpdatedBy = currentUser.Id
            };
            records.Add(record);
            await records.SaveAsync(ct);
            if (hasContact)
                await privacy.RecordAsync(ConsentKind.EmergencyContact, document, client.Id, ConsentChannel.FrontDesk, ct);
            await privacy.RecordAsync(document, client.Id, ConsentChannel.FrontDesk, ct);
            await audit.RecordAsync(currentUser.Id, "alta", "Paciente", client.Id.ToString(), email, ct);
            return new CreatedPatientDto(await GetAsync(client.Id, ct), password);
        }, ct);

    public async Task<PatientLookupDto> FindAsync(Guid patientId, CancellationToken ct)
    {
        var card = await clients.Clients
            .Where(client => client.Id == patientId)
            .ToClientCards()
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("Paciente no encontrado.");
        return ToLookup(card);
    }

    public async Task<PatientLookupDto> FindByDocumentAsync(string? number, CancellationToken ct)
    {
        var document = DocumentRules.Normalize(number);
        if (!DocumentRules.IsValid(document))
            throw new BusinessRuleException("El documento no es válido.");
        var card = await clients.Clients
            .Where(client => client.DocumentNumber == document || client.DocumentNumber.ToLower() == document.ToLower())
            .ToClientCards()
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("No hay un paciente con ese documento.");
        return ToLookup(card);
    }

    private static PatientLookupDto ToLookup(ClientCard card) =>
        new(
            card.ClientId,
            card.FirstName,
            card.LastName,
            card.DocumentNumber,
            card.BirthDate,
            card.Phone,
            card.HealthInsurance,
            card.MemberNumber,
            null,
            null);

    public async Task<IReadOnlyList<PatientLookupDto>> SearchAsync(string? query, CancellationToken ct)
    {
        var text = query?.Trim() ?? "";
        if (text.Length < 2)
            throw new BusinessRuleException("Escribí al menos 2 caracteres: documento, nombre o afiliado.");

        var needle = Normalize(text);
        var cards = await clients.Clients.ToClientCards().ToListAsync(ct);
        return cards
            .Where(card => Matches(card, needle))
            .OrderBy(card => card.LastName)
            .ThenBy(card => card.FirstName)
            .Take(12)
            .Select(ToLookup)
            .ToList();
    }

    private static bool Matches(ClientCard card, string needle)
    {
        var haystack = Normalize(string.Join(' ',
            card.FirstName,
            card.LastName,
            card.DocumentNumber,
            card.Phone,
            card.HealthInsurance,
            card.MemberNumber));
        return haystack.Contains(needle, StringComparison.Ordinal);
    }

    private static string Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return "";
        var decomposed = value.Normalize(NormalizationForm.FormD);
        var chars = decomposed.Where(c =>
            CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark && char.IsLetterOrDigit(c));
        return new string(chars.ToArray()).ToLowerInvariant();
    }

    public async Task<IReadOnlyList<MedicalRecordDto>> ListAsync(CancellationToken ct) =>
        await clients.Clients.OrderBy(c => c.LastName).ThenBy(c => c.FirstName).ToMedicalRecordDtos().ToListAsync(ct);

    public async Task<object> ListResultAsync(ListQuery query, CancellationToken ct)
    {
        if (!query.Paged) return await ListAsync(ct);
        var source = clients.Clients.AsQueryable();
        if (query.Filter == "incomplete")
            source = source.Where(c => c.Record == null);
        if (query.Term is string term)
            source = source.Where(c =>
                c.FirstName.ToLower().Contains(term) ||
                c.LastName.ToLower().Contains(term) ||
                c.DocumentNumber.ToLower().Contains(term) ||
                c.Phone.ToLower().Contains(term) ||
                (c.Record != null && c.Record.HealthInsurance != null && c.Record.HealthInsurance.ToLower().Contains(term)) ||
                (c.Record != null && c.Record.MemberNumber != null && c.Record.MemberNumber.ToLower().Contains(term)) ||
                (c.Record != null && c.Record.EmergencyContact != null && c.Record.EmergencyContact.ToLower().Contains(term)) ||
                (c.Record != null && c.Record.EmergencyPhone != null && c.Record.EmergencyPhone.ToLower().Contains(term)) ||
                c.HistoryNumber.ToString() == term);
        var ordered = (query.Sort, query.Desc) switch
        {
            ("phone", false) => source.OrderBy(c => c.Phone).ThenBy(c => c.LastName),
            ("phone", true) => source.OrderByDescending(c => c.Phone).ThenBy(c => c.LastName),
            ("coverage", false) => source.OrderBy(c => c.Record != null ? c.Record.HealthInsurance ?? "Particular" : "Particular").ThenBy(c => c.LastName),
            ("coverage", true) => source.OrderByDescending(c => c.Record != null ? c.Record.HealthInsurance ?? "Particular" : "Particular").ThenBy(c => c.LastName),
            ("emergency", false) => source.OrderBy(c => c.Record != null ? c.Record.EmergencyContact ?? "" : "").ThenBy(c => c.LastName),
            ("emergency", true) => source.OrderByDescending(c => c.Record != null ? c.Record.EmergencyContact ?? "" : "").ThenBy(c => c.LastName),
            ("history", false) => source.OrderBy(c => c.HistoryNumber),
            ("history", true) => source.OrderByDescending(c => c.HistoryNumber),
            ("updated", false) => source.OrderBy(c => c.Record != null ? c.Record.UpdatedAt : DateTimeOffset.MinValue).ThenBy(c => c.LastName),
            ("updated", true) => source.OrderByDescending(c => c.Record != null ? c.Record.UpdatedAt : DateTimeOffset.MinValue).ThenBy(c => c.LastName),
            ("patient", true) or ("name", true) => source.OrderByDescending(c => c.LastName).ThenByDescending(c => c.FirstName),
            _ => source.OrderBy(c => c.LastName).ThenBy(c => c.FirstName)
        };
        var page = await Pages.Materialize(ordered.ToMedicalRecordDtos(), query, ct);
        var all = await clients.Clients.CountAsync(ct);
        var incomplete = await clients.Clients.CountAsync(c => c.Record == null, ct);
        return new MedicalRecordPageDto(page.Items, page.Total, page.Page, page.PageSize, all, incomplete);
    }

    public async Task<MedicalRecordDto> GetAsync(Guid patientId, CancellationToken ct) =>
        await clients.Clients.Where(c => c.Id == patientId).ToMedicalRecordDtos().FirstOrDefaultAsync(ct)
        ?? throw new NotFoundException("Paciente no encontrado.");

    public Task<MedicalRecordDto> CorrectIdentityAsync(Guid patientId, CorrectIdentityCommand command, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            if (!command.IdentityVerified)
                throw new BusinessRuleException("Verificá la documentación antes de corregir la ficha.");
            if (command.BirthDate == default || command.BirthDate > DateOnly.FromDateTime(clock.GetUtcNow().DateTime))
                throw new BusinessRuleException("Revisá la fecha de nacimiento.");
            var client = await clients.LockAsync(patientId, ct);
            if (client.DocumentNumber != command.OriginalDocument || client.BirthDate != command.OriginalBirthDate)
                throw new ConflictException("La ficha cambió. Volvé a abrirla antes de guardar.");
            await SetDocumentAsync(client, command.DocumentNumber, ct);
            client.BirthDate = command.BirthDate;
            await audit.RecordAsync(currentUser.Id, "rectificación de identidad", "Paciente", patientId.ToString(), "Documentación verificada", ct);
            return await GetAsync(patientId, ct);
        }, ct);

    private async Task SetDocumentAsync(Client client, string documentNumber, CancellationToken ct)
    {
        var document = DocumentRules.Normalize(documentNumber);
        if (!DocumentRules.IsValid(document))
            throw new BusinessRuleException("El documento no es válido.");
        if (await clients.Clients.AnyAsync(c => c.Id != client.Id && c.DocumentNumber.ToLower() == document.ToLower(), ct))
            throw new ConflictException("Ya hay un paciente con ese documento.");

        if (!string.Equals(document, client.DocumentNumber, StringComparison.OrdinalIgnoreCase))
        {
            client.ClearActivation();
            client.IdentityVerifiedAt = null;
            client.IdentityVerifiedBy = null;
            if (client.UserId is Guid linked)
            {
                await users.RevokeWhatsAppAsync(linked, ct);
                await users.SetPendingDocumentAsync(linked, client.DocumentNumber, client.Phone, ct);
                client.UserId = null;
            }
            await audit.RecordAsync(currentUser.Id, "cambio de documento", "Paciente", client.Id.ToString(), "Requiere nueva verificación", ct);
        }
        client.DocumentNumber = document;
    }

    public Task<MedicalRecordDto> SaveAsync(Guid patientId, SaveMedicalRecordCommand command, CancellationToken ct) =>
        unitOfWork.InTransactionAsync(async () =>
        {
            var result = await validator.ValidateAsync(command, ct);
            if (!result.IsValid)
                throw new ValidationException(result.Errors);

            var client = await clients.LockAsync(patientId, ct);
            await SetDocumentAsync(client, command.DocumentNumber, ct);
            client.FirstName = command.FirstName.Trim();
            client.LastName = command.LastName.Trim();
            client.BirthDate = command.BirthDate;
            var phone = PhoneRules.Require(command.Phone);
            if (client.UserId is Guid accountId && client.Phone != phone)
                await users.RevokeWhatsAppAsync(accountId, ct);
            client.Phone = phone;

            var record = await records.GetByClientAsync(patientId, ct);
            if (record is null)
            {
                record = new MedicalRecord { Id = Guid.NewGuid(), ClientId = patientId };
                records.Add(record);
            }
            record.HealthInsurance = Clean(command.HealthInsurance);
            record.MemberNumber = Clean(command.MemberNumber);
            var contact = Clean(command.EmergencyContact);
            var contactPhone = PhoneRules.Optional(command.EmergencyPhone);
            var contactChanged = contact != record.EmergencyContact || contactPhone != record.EmergencyPhone;
            var agreedNow = false;
            if (contact is null && contactPhone is null)
                record.EmergencyContactAgreedAt = null;
            else if (contactChanged || command.EmergencyContactAgreed)
            {
                PrivacyService.RequireContactAgreed(command.EmergencyContactAgreed);
                record.EmergencyContactAgreedAt = clock.GetUtcNow();
                agreedNow = true;
            }
            record.EmergencyContact = contact;
            record.EmergencyPhone = contactPhone;
            record.UpdatedAt = clock.GetUtcNow();
            record.UpdatedBy = currentUser.Id;
            await records.SaveAsync(ct);
            if (agreedNow)
                await privacy.RecordAsync(ConsentKind.EmergencyContact, client.DocumentNumber, client.Id, ConsentChannel.FrontDesk, ct);

            if (client.UserId is Guid userId)
                await users.UpdateNameAsync(userId, command.FirstName.Trim(), command.LastName.Trim(), ct);
            await audit.RecordAsync(currentUser.Id, "ficha", "Paciente", record.Id.ToString(), client.Id.ToString(), ct);
            return await GetAsync(patientId, ct);
        }, ct);

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
