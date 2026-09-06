# ADR 0009: External Parish Payment Processing

- Status: Accepted
- Date: 2026-09-05
- Decision owners: Valopankki project
- Reviewers: As applicable
- Related documents: `docs/06-payments-and-reconciliation.md`
- Supersedes:
- Superseded by:

## Context

Valopankki needs to record purchases and calculate obligations to photographers and any applicable Valopankki fee recipients. It is not intended to become a payment institution or central funds-holding service. Parishes already have established financial processes for approving and paying obligations.

## Decision drivers

- Keep funds and payment execution outside Valopankki.
- Provide accurate, auditable payable records.
- Prevent duplicate exports.
- Distinguish export from actual payment.
- Support parish-specific financial workflows.

## Considered options

### Marketplace payment provider

Pros: automated checkout and settlement. Cons: introduces payment-provider contracts, funds flow, reconciliation, fees, and additional operational and regulatory complexity.

### Valopankki holds and pays funds

Pros: centralised marketplace settlement. Cons: substantially expands financial and operational responsibilities and is outside the intended product scope.

### Parish handles payments externally

Pros: fits existing parish finance processes and keeps funds outside Valopankki. Cons: payment status requires export/reconciliation integration or manual confirmation.

## Decision

Valopankki records approved purchases and payment obligations but **does not hold funds or execute payments**.

Valopankki responsibilities are to:

- record approved purchases;
- calculate photographer compensation;
- calculate any applicable Valopankki fee;
- create separate payable obligations where recipients differ;
- generate payment exports;
- prevent double export;
- accept reconciliation data;
- show payment status to authorised users.

The parish transfers or imports payment information into its normal financial system, approves expenditure, executes payment, handles accounting, tax, withholding, and statutory reporting, and reconciles or communicates payment results.

Payment state is explicitly separated:

`approved -> exported -> transferred -> paid -> reconciled`

An approved payable is not exported automatically unless the configured workflow says so. Exported does not mean transferred; transferred does not mean paid; paid does not mean reconciled.

Export formats are configurable by tenant and may include CSV, spreadsheet, structured payment material, or API integration. Finance maker-checker approval is required. The same payable cannot appear in two active export batches. Exported batches are immutable; corrections use adjustments or compensating records.

Photographer compensation and Valopankki fees are separate obligations when payable to different recipients. Payment information is held in the finance region. Payment is never marked completed based only on export.

Licence delivery timing is separately configurable or decided by a later ADR.

## Consequences

### Positive

- No funds are held by Valopankki.
- Parish finance processes remain authoritative for payment execution.
- Payment obligations remain auditable.
- Duplicate export can be prevented systematically.

### Negative

- Reconciliation is required to know actual payment status.
- Parish-specific export formats increase integration complexity.
- Some payment automation remains outside Valopankki.

### Risks and mitigations

**Duplicate payment:** immutable export batches and unique payable/batch constraints.

**False paid status:** only reconciliation or an authorised finance confirmation can mark payment completed.

**Incorrect recipient:** keep payee identity and payment destination in the finance region and require appropriate approval.

**Export leakage:** restrict finance operations and audit exports.

## Compliance and security impact

Keeping funds and payment execution outside Valopankki reduces financial scope. The architecture still requires appropriate accounting, tax, employment, and privacy review for the actual deployment; this ADR is not legal or tax advice.

## Implementation constraints

- Valopankki does not hold or transfer funds.
- Valopankki does not execute parish payments.
- Never call the parish finance system “Nodma”; refer to the parish's normal financial system.
- Approved, exported, transferred, paid, and reconciled are distinct states.
- Exported batches are immutable.
- Duplicate active exports are prevented.
- Compensation and Valopankki fees are separate obligations when appropriate.

## Validation

Test duplicate-export prevention, immutable batches, failed exports, corrections, reconciliation, partial payment, different recipients, free purchases, and finance-role access. Verify that an export alone cannot produce a `paid` state.

## Revisit conditions

Reconsider if Valopankki later needs integrated checkout, funds settlement, automated bank connectivity, or another payment model.
