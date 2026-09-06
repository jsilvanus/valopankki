# Data model

## 1. Modelling conventions

- Primary keys are opaque UUIDs.
- Timestamps are stored in UTC.
- Monetary values use fixed-precision decimals plus ISO currency code.
- Consent, rights, financial, and audit events are append-only where history matters.
- Direct identifiers are encrypted and segregated.
- Cross-region relationships use opaque references and service assertions rather than unrestricted joins.
- State dimensions are separate. Do not use one generic `status` for review, listing, licence, consent, payment, and publication.
- Postgres enums may be used cautiously, but lookup tables or constrained text are preferable where controlled values are likely to evolve.

## 2. Identity and tenancy

```text
Tenant
- tenant_id: uuid PK
- tenant_type: parish | parish_union | diocese | church_organisation | contributor | platform
- legal_name
- organisation_identifier
- status: active | suspended | closed
- created_at
- updated_at
```

```text
TenantDomain
- domain_id: uuid PK
- tenant_id: uuid FK
- hostname: citext UNIQUE
- verification_state: pending | verified | revoked
- valid_from
- valid_until: nullable
```

```text
UserAccount
- user_id: uuid PK
- authentication_subject: text UNIQUE
- authentication_provider
- status: active | suspended | closed
- created_at
- last_authenticated_at
```

```text
TenantMembership
- membership_id: uuid PK
- tenant_id: uuid FK
- user_id: uuid FK
- role_code
- status
- valid_from
- valid_until: nullable
- granted_by_user_id
```

```text
MarketplaceParticipant
- participant_id: uuid PK
- tenant_id: uuid FK
- participant_type
- verification_state: pending | verified | suspended | revoked
- verified_by_user_id
- verified_at
- valid_until: nullable
```

## 3. Commercial and contributor identities

Do not collapse account, contributor, rights holder, payee, and depicted person into one entity.

```text
CommercialParty
- party_id: uuid PK
- party_type: individual | sole_trader | company | association | parish | platform_operator
- public_display_name
- legal_name_encrypted: nullable
- organisation_identifier_encrypted: nullable
- country_code
- status
```

```text
UserPartyLink
- user_id: uuid FK
- party_id: uuid FK
- relationship_type: contributor | representative | finance_contact | authorised_agent
- verification_state
- valid_from
- valid_until: nullable
```

## 4. Media assets

```text
Asset
- asset_id: uuid PK
- owner_tenant_id: uuid FK
- submitted_by_user_id: uuid FK
- asset_type: photo | video | audio | illustration | document
- title
- description
- capture_date: nullable
- approximate_location: nullable
- original_object_key
- original_sha256
- mime_type
- byte_size
- width: nullable
- height: nullable
- duration_ms: nullable
- review_state: uploaded | scanning | awaiting_review | reviewed | rejected
- catalogue_state: private | listed | withdrawn | archived
- created_at
- updated_at
- deleted_at: nullable
```

```text
AssetVariant
- variant_id: uuid PK
- source_asset_id: uuid FK
- parent_variant_id: nullable FK
- owner_tenant_id: uuid FK
- variant_type: original | crop | blur | trim | mute | composite | anonymised | transcoded
- object_key
- object_sha256
- transformation_manifest: jsonb
- generated_by_type: human | automated | mixed
- generated_by_user_id: nullable FK
- ai_involved: boolean
- review_state: draft | awaiting_review | approved | rejected
- approved_by_user_id: nullable
- approved_at: nullable
- created_at
```

```text
LibraryAsset
- library_asset_id: uuid PK
- tenant_id: uuid FK
- asset_id: uuid FK
- licence_grant_id: nullable FK
- acquisition_type: internal_upload | free_marketplace | paid_marketplace | commissioned | shared
- library_state: available | conditional | restricted | expired | withdrawn | archived
- local_title
- local_notes: nullable
- acquired_at
UNIQUE (tenant_id, asset_id, licence_grant_id)
```

```text
LibraryCollection
- collection_id: uuid PK
- tenant_id: uuid FK
- name
- description
- visibility
- created_by_user_id
```

```text
LibraryCollectionItem
- collection_id: uuid FK
- library_asset_id: uuid FK
- ordering_key
PRIMARY KEY (collection_id, library_asset_id)
```

## 5. Appearance detection and person relationships

```text
DetectedAppearance
- detection_id: uuid PK
- asset_id: uuid FK
- variant_id: nullable FK
- time_start_ms: nullable
- time_end_ms: nullable
- geometry_type: rectangle | polygon | mask | audio_segment
- geometry_normalised: jsonb
- detection_type: face | person | voice
- detector_name
- detector_version
- confidence
- review_state: proposed | confirmed | rejected
- created_at
```

```text
AppearanceReview
- review_id: uuid PK
- detection_id: uuid FK
- reviewed_by_user_id: uuid FK
- decision: confirmed | false_positive | not_recognisable | incidental | needs_review
- reason_code
- reviewed_at
```

```text
AssetPersonAppearance
- appearance_id: uuid PK
- asset_id: uuid FK
- source_detection_id: nullable FK
- protected_person_ref: nullable uuid
- recognisability: identifiable | potentially_identifiable | incidental | not_identifiable
- prominence: primary | secondary | background
- time_start_ms: nullable
- time_end_ms: nullable
- geometry_normalised: jsonb
- identification_state: unknown | claimed | verified | disputed
- review_state
- created_at
- updated_at
```

```text
AppearancePersonClaim
- claim_id: uuid PK
- appearance_id: uuid FK
- claimed_person_ref: uuid
- claim_method: photographer_statement | subject_self_identification | guardian_identification | parish_verification
- confidence_state: unverified | contact_verified | subject_confirmed | representative_confirmed | parish_confirmed | disputed
- claimed_by_user_id: nullable
- created_at
- verified_at: nullable
```

```text
VariantAppearance
- variant_appearance_id: uuid PK
- variant_id: uuid FK
- source_appearance_id: uuid FK
- resulting_geometry_normalised: nullable jsonb
- visibility_state: recognisable | potentially_recognisable | anonymised | removed
- determination_method: automatic | human | mixed
- verified_by_user_id: nullable
- verified_at: nullable
```

## 6. Subject identity and consent-vault entities

```text
Person
- person_id: uuid PK
- identity_state: unverified | contact_verified | strongly_verified | disputed
- display_name_encrypted: nullable
- legal_name_encrypted: nullable
- age_band: under_13 | 13_15 | 16_17 | adult | unknown
- date_of_birth_encrypted: nullable
- preferred_language
- merged_into_person_id: nullable FK
- restriction_state
- created_at
- updated_at
```

```text
ContactPoint
- contact_id: uuid PK
- person_id: uuid FK
- contact_type: email | phone | postal
- value_encrypted
- lookup_token: nullable
- verification_state
- verified_at: nullable
- valid_from
- valid_until: nullable
- is_primary
```

```text
RepresentativeAuthority
- authority_id: uuid PK
- represented_person_id: uuid FK
- representative_person_id: uuid FK
- authority_type: guardian | court_appointed | power_of_attorney | other
- evidence_type
- evidence_object_key: nullable
- evidence_sha256: nullable
- verification_level
- status: proposed | verified | expired | revoked | disputed
- verified_by_user_id: nullable
- verified_at: nullable
- valid_from
- valid_until: nullable
```

```text
IdentityConsentInvitation
- invitation_id: uuid PK
- appearance_ref: uuid
- intended_subject_person_id: nullable FK
- representative_person_id: nullable FK
- contact_value_encrypted
- contact_lookup_token
- single_use_token_hash
- expires_at
- opened_at: nullable
- completed_at: nullable
- outcome: pending | confirmed_identity | denied_identity | expired | cancelled
- created_by_user_ref
```

```text
PrivacyNoticeVersion
- notice_version_id: uuid PK
- controller_tenant_ref: uuid
- version
- language
- rendered_content_object_key
- content_sha256
- effective_from
- retired_at: nullable
- approved_by_user_ref
```

```text
ConsentFormVersion
- form_version_id: uuid PK
- controller_tenant_ref: uuid
- version
- language
- question_schema: jsonb
- rendered_form_object_key
- content_sha256
- effective_from
- retired_at: nullable
```

```text
ConsentRecord
- consent_id: uuid PK
- subject_person_id: uuid FK
- given_by_person_id: uuid FK
- representative_authority_id: nullable FK
- controller_tenant_ref: uuid
- consent_type: standard | explicit_special_category
- decision_at_creation: granted | refused
- captured_at
- effective_from
- expires_at: nullable
- capture_method: web | paper | in_person_digital | imported
- notice_version_id: uuid FK
- form_version_id: uuid FK
- language
- evidence_bundle_id: uuid UNIQUE
- subject_age_band_at_capture
- capacity_review_state
- created_by_user_ref: nullable
```

```text
ConsentScope
- consent_scope_id: uuid PK
- consent_id: uuid FK
- asset_ref: nullable uuid
- asset_collection_ref: nullable uuid
- purpose_code
- religious_context_code
- channel_code
- audience_code
- geography_code
- named_controller_tenant_ref: nullable uuid
- recipient_group_code: nullable
- commercial_promotion_allowed
- paid_media_allowed
- editing_permission_set: jsonb
- scope_decision: granted | refused
- valid_from
- valid_until: nullable
```

```text
ConsentEvidenceBundle
- evidence_bundle_id: uuid PK
- erasure_domain_id: uuid
- canonical_payload_object_key
- canonical_payload_sha256
- signed_statement_object_key: nullable
- integrity_signature
- captured_at
- capture_system
- session_or_transaction_id
- authenticated_account_ref: nullable uuid
- evidence_retention_class
```

```text
ConsentStateEvent
- event_id: uuid PK
- consent_id: uuid FK
- event_type: granted | refused | withdrawn | expired | superseded | restricted
- event_at
- effective_at
- actor_person_id: nullable FK
- actor_user_ref: nullable uuid
- reason_code
- related_request_id: nullable uuid
- previous_event_hash: nullable
- event_hash
```

```text
WithdrawalRequest
- withdrawal_id: uuid PK
- subject_person_id: uuid FK
- submitted_by_person_id: uuid FK
- representative_authority_id: nullable FK
- received_at
- authenticated_at: nullable
- scope_type: all | selected_consents | selected_assets | selected_channels | selected_tenants
- scope_payload: jsonb
- status: received | identity_check | evaluating | propagating | completed | disputed
- effective_at
- case_owner_user_ref
- completed_at: nullable
```

## 7. Rights and employee-created media

```text
PhotographyAssignment
- assignment_id: uuid PK
- employer_tenant_id: uuid FK
- employee_user_id: uuid FK
- assignment_type: standing_job_duty | specific_event_assignment | commissioned_asset
- description
- rights_policy_version_id: nullable uuid
- marketplace_distribution_included
- paid_marketplace_included
- payment_beneficiary_rule
- valid_from
- valid_until: nullable
- approved_by_user_id
```

```text
AssetCreationContext
- asset_id: uuid PK/FK
- photographer_party_id: uuid FK
- context_type: assigned_employment_duty | incidental_during_work | private_creation | commissioned_external_work | unknown
- photography_assignment_id: nullable FK
- device_owner: employee | parish | third_party | unknown
- uploader_declaration_id: uuid
- reviewed_at: nullable
```

```text
AssetRightsHolder
- rights_holder_id: uuid PK
- asset_id: uuid FK
- party_id: uuid FK
- right_type: copyright_owner | photographer_related_right | exclusive_licensee | authorised_agent | other
- valid_from
- valid_until: nullable
- evidence_reference
- verification_state
```

```text
AssetRightsAuthority
- authority_id: uuid PK
- asset_id: uuid FK
- rights_holder_party_id: uuid FK
- uploader_user_id: uuid FK
- authority_source: photography_assignment | employment_policy | employee_uploader_licence | contributor_licence | commissioned_work | assignment | third_party_licence
- own_parish_library
- own_parish_publication
- inter_parish_sharing
- free_marketplace
- paid_marketplace
- sublicensing_allowed
- editing_rights: jsonb
- ai_rights: jsonb
- attribution_terms: jsonb
- valid_from
- valid_until: nullable
- evidence_reference
- verification_state: declared | document_verified | disputed | expired
- reviewed_by_user_id: nullable
- reviewed_at: nullable
```

```text
RevenueEntitlement
- entitlement_id: uuid PK
- asset_id: uuid FK
- beneficiary_party_id: uuid FK
- entitlement_type: photographer | employing_parish | other_rights_holder
- calculation_rule: jsonb
- valid_from
- valid_until: nullable
- agreement_reference
```

## 8. Marketplace and licensing

```text
AssetListing
- listing_id: uuid PK
- asset_id: uuid FK
- seller_tenant_id: uuid FK
- availability_mode: non_exclusive | exclusive | limited_quantity | direct_assignment
- price_amount
- currency
- free_of_charge
- quantity_limit: nullable
- available_from
- available_until: nullable
- status: draft | active | paused | sold_out | withdrawn
```

```text
ListingAudience
- listing_audience_id: uuid PK
- listing_id: uuid FK
- audience_type: named_tenant | tenant_group | diocese_group | all_verified_parishes | all_verified_church_organisations
- audience_reference: nullable uuid
- valid_from
- valid_until: nullable
```

```text
LicenceOffer
- offer_id: uuid PK
- listing_id: uuid FK
- licence_terms_version_id: uuid
- permitted_tenant_types: text[]
- permitted_purposes: text[]
- permitted_channels: text[]
- geography_codes: text[]
- licence_duration
- exclusivity_scope: jsonb
- editing_rights: jsonb
- valid_from
- valid_until: nullable
```

```text
Purchase
- purchase_id: uuid PK
- buyer_tenant_id: uuid FK
- seller_tenant_id: uuid FK
- listing_id: uuid FK
- offer_id: uuid FK
- proposed_use_id: nullable uuid
- currency
- asset_price_amount
- valopankki_fee_amount
- other_fee_amount
- total_payable_amount
- pricing_rule_version_id: nullable uuid
- status: draft | awaiting_approval | approved | exported | partially_paid | paid | cancelled | disputed
- approved_by_user_id: nullable
- approved_at: nullable
- created_at
```

```text
LicenceGrant
- licence_grant_id: uuid PK
- offer_id: uuid FK
- asset_id: uuid FK
- seller_tenant_id: uuid FK
- buyer_tenant_id: uuid FK
- purchase_id: nullable FK
- granted_at
- valid_from
- valid_until: nullable
- terms_snapshot_object_key
- terms_snapshot_sha256
- exclusivity_scope: jsonb
- status: active | expired | terminated | disputed
```

## 9. Proposed use and clearance

```text
ProcessingAuthorisation
- authorisation_id: uuid PK
- subject_person_ref: uuid
- controller_tenant_id: uuid FK
- processing_activity_code
- article_6_basis_code
- article_9_condition_code: nullable
- consent_id_ref: nullable uuid
- legal_assessment_reference
- valid_from
- valid_until: nullable
- status
```

```text
ProposedUse
- proposed_use_id: uuid PK
- asset_id: uuid FK
- variant_id: uuid FK
- requesting_tenant_id: uuid FK
- publishing_controller_tenant_id: uuid FK
- purpose_code
- religious_context_code
- channel_code
- audience_code
- geography_code
- campaign_id: nullable uuid
- planned_publish_at
- planned_unpublish_at: nullable
- caption_or_context
- requested_editing_operations: jsonb
- requested_ai_operations: jsonb
- created_by_user_id
- created_at
```

```text
SensitivityAssessment
- assessment_id: uuid PK
- asset_id: uuid FK
- variant_id: nullable FK
- proposed_use_id: nullable FK
- reveals_religion
- reveals_health
- reveals_vulnerability
- contains_child
- contains_pastoral_or_diaconal_context
- contains_funeral_or_bereavement_context
- contains_conversion_or_interfaith_context
- assessment_basis
- determination_method: automatic | human | mixed
- assessed_by_user_id
- assessed_at
- review_status: approved | blocked | manual_review
```

```text
ClearanceDecision
- decision_id: uuid PK
- proposed_use_id: uuid FK
- decision: allow | allow_with_conditions | deny | manual_review
- evaluated_at
- policy_version
- consent_snapshot_sha256
- licence_snapshot_sha256
- appearance_snapshot_sha256
- ai_provenance_snapshot_sha256
- reason_codes: text[]
- conditions: jsonb
- valid_until
- decided_by_type: rules_engine | human | mixed
- human_reviewer_user_id: nullable
```

```text
ClearanceAssertion
- assertion_id: uuid PK
- asset_id: uuid FK
- variant_id: uuid FK
- buyer_tenant_id: uuid FK
- proposed_use_id: uuid FK
- decision
- checked_at
- expires_at
- policy_version
- pseudonymous_subject_count
- conditions: jsonb
- integrity_signature
```

## 10. AI provenance

```text
AISystem
- ai_system_id: uuid PK
- provider
- system_name
- system_version
- deployment_type: hosted | self_hosted | external_api
- purpose
- processing_location
- retention_terms_reference
- approved_use_cases: text[]
- prohibited_use_cases: text[]
- risk_review_reference
- status: approved | restricted | prohibited | retired
- valid_from
- valid_until: nullable
```

```text
AIProvenance
- provenance_id: uuid PK
- asset_id: nullable FK
- variant_id: nullable FK
- ai_system_id: uuid FK
- operation: generated | generative_fill | object_removal | face_or_body_modification | background_replacement | colour_adjustment | denoise | upscale | crop_suggestion | person_detection | caption_generation | translation
- materiality: none | assistive | cosmetic | material | synthetic
- performed_by_user_id: nullable
- performed_at
- source_asset_id: nullable FK
- provenance_manifest: jsonb
- machine_readable_mark_present
- human_reviewed
- human_reviewer_user_id: nullable
- disclosure_required
- disclosure_class
- disclosure_text
```

## 11. Publication and withdrawal propagation

```text
PublicationRecord
- publication_id: uuid PK
- tenant_id: uuid FK
- proposed_use_id: uuid FK
- clearance_decision_id: uuid FK
- asset_id: uuid FK
- variant_id: uuid FK
- channel_code
- destination_reference
- published_at
- planned_unpublish_at: nullable
- actually_unpublished_at: nullable
- caption_snapshot
- ai_disclosure_snapshot
- status: scheduled | published | unpublished | failed | externally_retained
- created_by_user_id
```

```text
DeliveryRecord
- delivery_id: uuid PK
- licence_grant_id: uuid FK
- buyer_tenant_id: uuid FK
- asset_id: uuid FK
- variant_id: uuid FK
- clearance_assertion_id: uuid FK
- delivered_at
- delivery_method
- recipient_user_id
- object_access_expired_at
```

```text
WithdrawalPropagationJob
- job_id: uuid PK
- withdrawal_ref: uuid
- asset_id: uuid FK
- publication_id: nullable FK
- target_tenant_id: uuid FK
- required_action: unpublish | cancel_schedule | delete_delivery_copy | replace_with_redacted_copy | stop_future_use | notify_recipient | record_print_exception
- deadline
- status: queued | running | completed | failed | accepted_exception
- attempt_count
- completed_at: nullable
- evidence_reference: nullable
```

## 12. Finance reference model

Finance entities are described fully in `06-payments-and-reconciliation.md`. Core references include:

```text
PayableObligation
PaymentExportBatch
PaymentExportItem
PaymentReconciliation
PaymentResult
PayableAdjustment
```

No payment state is inferred from licence or delivery state.

## 13. Retention, erasure, and audit

```text
RetentionPolicy
- retention_policy_id: uuid PK
- retention_class
- controller_tenant_ref: nullable uuid
- trigger_event
- duration
- legal_basis_or_justification
- deletion_action: delete | anonymise | restrict | archive | cryptoshred
- review_interval
- approved_by_user_ref
- valid_from
- valid_until: nullable
```

```text
ErasureDomain
- erasure_domain_id: uuid PK
- domain_type: person | consent_case | invitation | evidence_bundle | asset | payment_identity
- subject_reference
- wrapped_kek
- kms_key_version
- status: active | destruction_scheduled | destroyed | legal_hold
- created_at
- destroyed_at: nullable
```

```text
ErasureCertificate
- certificate_id: uuid PK
- erasure_domain_id: uuid
- request_id: uuid
- destruction_requested_at
- destruction_completed_at
- key_provider
- destroyed_key_version_reference
- affected_object_count
- verification_method
- outcome
- certificate_signature
```

```text
AuditEvent
- audit_event_id: uuid PK
- occurred_at
- request_id
- actor_user_ref: nullable uuid
- actor_tenant_ref: nullable uuid
- actor_type: user | service | administrator | automated_job
- action_code
- object_type
- object_id
- outcome: success | denied | failed
- purpose_code: nullable
- source_service
- source_ip_token: nullable
- metadata_minimised: jsonb
- previous_event_hash: nullable
- event_hash
```

## 14. Relationship map

```text
Tenant -- TenantDomain
Tenant -- TenantMembership -- UserAccount
Tenant -- LibraryAsset -- Asset -- AssetVariant
Asset -- DetectedAppearance -- AssetPersonAppearance -- protected Person reference
Asset -- AssetRightsAuthority -- CommercialParty
Asset -- AssetListing -- LicenceOffer -- LicenceGrant -- buyer Tenant
Asset -- AIProvenance -- AISystem

Person -- ContactPoint
Person -- RepresentativeAuthority
Person -- ConsentRecord -- ConsentScope
ConsentRecord -- ConsentEvidenceBundle
ConsentRecord -- ConsentStateEvent

Asset + Variant + intended controller/purpose/context/channel
  -> ProposedUse
  -> SensitivityAssessment
  -> ClearanceDecision
  -> ClearanceAssertion
  -> DeliveryRecord / PublicationRecord

Purchase
  -> LicenceGrant
  -> PayableObligation
  -> PaymentExportItem
  -> PaymentResult
```

## 15. Required invariants

1. Consent records are immutable after issuance.
2. Every consent references immutable notice and form versions.
3. Standard and explicit special-category consent remain distinguishable.
4. Guardian action is not recorded as action by the child.
5. Rights authority, consent, licence, and clearance remain separate.
6. Refusals are not overwritten.
7. Withdrawal creates events and propagation jobs.
8. No canonical asset has a universal consent or approval flag.
9. Clearance always identifies a variant and proposed use.
10. Every identifiable non-incidental person in the selected variant is evaluated.
11. Buyers do not obtain subject PII or raw evidence by default.
12. A licence cannot enlarge consent scope.
13. Expired or disputed representative authority blocks new representative-mediated action.
14. Employee rights are not inferred from working time, employment, device ownership, or event attendance.
15. Marketplace authority is explicit for free and paid offerings.
16. AI provenance follows every derivative.
17. Payment export is not payment confirmation.
18. Expired clearance assertions cannot authorise delivery or publication.
19. Missing authorisation context means deny.
20. Cross-region links do not create unrestricted access.
