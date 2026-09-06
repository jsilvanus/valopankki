# Payments and reconciliation

## 1. Boundary decision

Valopankki does not hold funds, operate seller balances, execute bank transfers, or process cards.

Valopankki:

- records approved acquisitions;
- calculates photographer compensation;
- calculates any applicable Valopankki fee;
- creates payee-specific obligations;
- produces controlled exports;
- accepts or records payment results;
- shows reconciled status.

Each parish:

- imports or transfers obligations into its normal financial system;
- approves expenditure under its own controls;
- executes payment;
- handles accounting, tax, withholding, invoicing, and statutory reporting;
- reconciles results back to Valopankki.

Do not refer to a product named "Nodma." The integration target is the parish's normal financial system.

## 2. Separation of states

```text
purchase approved != payable approved
payable approved != exported
exported != transferred
transferred != accepted by finance system
accepted != paid
paid != reconciled
```

Licence, delivery, and payment states are independent.

## 3. Purchase model

```text
Purchase
- purchase_id
- buyer_tenant_id
- seller_tenant_id
- listing_id
- offer_id
- proposed_use_id: nullable
- asset_price_amount
- valopankki_fee_amount
- other_fee_amount
- currency
- total_payable_amount
- pricing_rule_version_id
- status
- approved_by_user_id
- approved_at
- created_at
```

The purchase stores an immutable commercial snapshot.

## 4. Payable obligations

One purchase can create multiple obligations:

```text
EUR 100 payable to photographer
EUR 10 payable to Valopankki fee recipient
```

```text
PayableObligation
- payable_id: uuid PK
- purchase_id: uuid FK
- buyer_tenant_id: uuid FK
- payee_party_ref: uuid
- obligation_type: photographer_compensation | valopankki_fee | refund | adjustment
- gross_amount
- withholding_amount
- net_amount
- currency
- due_date
- accounting_reference
- cost_centre_reference: nullable
- project_reference: nullable
- tax_treatment_code
- payment_method: external_parish_payment
- status: pending | approved | queued_for_export | exported | acknowledged | paid | partially_paid | rejected | cancelled | disputed
- created_at
```

The Valopankki fee must not be hidden in the photographer's amount. Model the recipient and bearer explicitly.

## 5. Fee rules

Supported fee models:

### Buyer-added fee

```text
asset price: EUR 100
Valopankki fee: EUR 10
buyer total: EUR 110
photographer obligation: EUR 100
fee-recipient obligation: EUR 10
```

### Seller-deducted commission

```text
licence price: EUR 100
Valopankki fee: EUR 10
buyer total: EUR 100
photographer obligation: EUR 90
fee-recipient obligation: EUR 10
```

### Parish-funded internal fee

The photographer amount and internal service allocation are separate.

```text
PricingRuleVersion
- pricing_rule_version_id
- owner_tenant_id
- version
- fee_type: no_fee | fixed | percentage | tiered
- fee_bearer: buyer | seller | internal_parish
- fee_recipient_party_ref
- fixed_amount: nullable
- percentage_rate: nullable
- minimum_amount: nullable
- maximum_amount: nullable
- tax_code
- rounding_rule
- effective_from
- effective_until: nullable
- approved_by_user_id
```

Snapshot the rule at approval. Later configuration changes do not alter existing obligations.

## 6. Payee and destination

```text
PayeeProfile
- payee_id: uuid PK
- commercial_party_ref: uuid
- payee_type: individual | sole_trader | company | association | parish
- legal_name_encrypted
- organisation_identifier_encrypted: nullable
- tax_residence_country
- tax_profile_state
- status
```

```text
PaymentDestination
- destination_id: uuid PK
- payee_id: uuid FK
- account_holder_name_encrypted
- iban_encrypted
- iban_lookup_token
- bic_encrypted: nullable
- verification_state: unverified | pending | verified | rejected | expired
- verified_by_user_ref
- verified_at: nullable
- valid_from
- valid_until: nullable
```

Bank data resides in the finance region. A destination change triggers reverification, notification to an established contact, audit, and manual review or cooling-off where appropriate.

## 7. Payment export

```text
PaymentExportBatch
- export_batch_id: uuid PK
- buyer_tenant_id: uuid FK
- target_system_code: parish_finance_system
- export_format_version
- period_start
- period_end
- currency
- item_count
- total_amount
- generated_by_user_id
- generated_at
- approved_by_user_id: nullable
- approved_at: nullable
- file_object_key
- file_sha256
- status: draft | generated | awaiting_approval | approved | transferred | acknowledged | rejected | reconciled | cancelled
```

```text
PaymentExportItem
- export_item_id: uuid PK
- export_batch_id: uuid FK
- payable_id: uuid FK
- line_number
- payee_name_snapshot_encrypted
- destination_snapshot_encrypted
- amount
- currency
- due_date
- payment_reference
- message
- accounting_reference
- cost_centre_reference
- tax_code
- withholding_amount
- status: included | accepted | rejected | paid | returned | superseded
```

A payable cannot belong to more than one active export. Approved and transferred batches are immutable. A correction creates a new batch or adjustment.

## 8. Export adapters

```text
PaymentExportAdapter
- adapter_id
- tenant_id
- system_code: parish_finance_system
- format_code
- format_version
- configuration_encrypted
- valid_from
- valid_until: nullable
- status
```

Possible integrations:

- CSV;
- spreadsheet;
- structured payment file;
- invoice or accounting export;
- API.

The exact format is configured per parish rather than assumed globally.

## 9. Maker-checker control

```text
maker selects approved obligations and generates batch
checker reviews recipient count, totals and exceptions
checker approves batch
finance user transfers/downloads it
```

The same user should not be the sole maker and approver for a payment-causing export. All downloads and transfers are audited.

## 10. Reconciliation

```text
PaymentReconciliation
- reconciliation_id: uuid PK
- buyer_tenant_id
- source_system_code: parish_finance_system
- imported_file_object_key: nullable
- imported_file_sha256: nullable
- imported_at
- imported_by_user_id
- status: processing | completed | completed_with_exceptions | failed
```

```text
PaymentResult
- payment_result_id: uuid PK
- payable_id: uuid FK
- export_item_id: nullable FK
- external_payment_reference
- execution_date
- paid_amount
- currency
- result: paid | partially_paid | rejected | returned | unknown
- rejection_or_return_code: nullable
- evidence_reference
- recorded_at
```

Valopankki marks a payable paid only from reconciliation or an authorised finance confirmation with evidence, not from export alone.

## 11. Adjustments

```text
PayableAdjustment
- adjustment_id: uuid PK
- original_payable_id: uuid FK
- adjustment_type: cancellation | correction | refund | additional_payment | fee_correction
- amount
- reason_code
- created_by_user_id
- approved_by_user_id
- created_at
```

Never rewrite a settled amount. Use compensating records.

## 12. Delivery timing

Tenant policy may eventually permit:

```text
purchase_approved
payment_exported
payment_reconciled
```

For established parish procurement, delivery after authorised purchase approval is likely practical, but the choice remains subject to the proposed licence-activation ADR. Regardless of timing, delivery requires current clearance.

## 13. Consent withdrawal and payment

Later withdrawal of a depicted person's consent does not automatically reverse a photographer's valid payment. Contracts and policy must distinguish:

- normal withdrawal risk;
- false contributor declarations;
- rights infringement;
- invalid consent evidence;
- buyer misuse outside the licence;
- refunds before delivery;
- paid advertisements or exclusive transactions.

## 14. Data separation

Keep separate:

```text
UserAccount: authentication
CommercialParty: marketplace and rights
PayeeProfile: financial identity
Person: depicted-person consent identity
```

They may refer to the same natural person but are not automatically merged or broadly visible.

## 15. Open finance questions

- required invoice model;
- self-billing versus seller invoicing;
- VAT handling;
- withholding and income classification;
- statutory reporting;
- retention periods;
- foreign payees;
- treatment of employee income and conflicts;
- application of platform-reporting obligations;
- exact Valopankki fee recipient and tax treatment.

These require parish finance and tax review before production.

## 16. Validation tests

- free acquisition creates no photographer payable;
- paid acquisition creates correct payee obligations;
- separate Valopankki fee recipient;
- buyer-added and seller-deducted fee calculations;
- two users attempt to export the same payable;
- destination changes after batch approval;
- payment rejected or returned;
- partial payment;
- correction after reconciliation;
- export transferred but never paid;
- payment made outside Valopankki and manually reconciled;
- finance user cannot access consent vault;
- media user cannot access payment destination.
