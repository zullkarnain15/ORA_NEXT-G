# Proposed Entity Relationship Diagram

The diagram is a target design, not a live schema. Fields shown are representative keys and relationships; the schema catalog is authoritative for evidence status.

```mermaid
erDiagram
  participants ||--o{ participant_credentials : has
  participants ||--o{ participant_sessions : opens
  participants ||--o{ participant_memberships : holds
  guilds ||--o{ participant_memberships : includes
  participants ||--o{ activities : owns
  activities ||--o{ activity_sync_attempts : receives
  activities ||--o{ activity_duplicate_relations : may_have
  participants ||--o{ xp_ledger : earns
  activities ||--o{ xp_ledger : source
  participants ||--o{ quest_claims : claims
  quests ||--o{ quest_claims : defines
  participants ||--o{ attendance_records : checks_in
  events ||--o{ attendance_records : records
  participants ||--o{ reward_transactions : receives
  events ||--o{ reward_transactions : may_trigger
  quests ||--o{ reward_transactions : may_trigger
  participants ||--o{ xp_balances : summarizes
  participants ||--o{ streak_facts : accumulates
  import_batches ||--o{ activities : imports
  migration_batches ||--o{ migration_exceptions : produces
  admin_sessions ||--o{ audit_events : actor
  participants ||--o{ audit_events : subject

  participants {
    uuid id PK
    text nik UK
    text status
    text nickname
  }
  participant_credentials {
    uuid id PK
    uuid participant_id FK
    text credential_hash
  }
  activities {
    uuid id PK
    uuid participant_id FK
    text source_activity_id UK
    timestamptz started_at
    numeric distance_km
    text status
  }
  xp_ledger {
    uuid id PK
    uuid participant_id FK
    text business_key UK
    integer xp_delta
  }
  reward_transactions {
    uuid id PK
    uuid participant_id FK
    text business_key UK
    integer xp_delta
  }
```

`User_Stats`, leaderboard rows, quest progress, and guild aggregates are projections/queries, not independent authorities for historical facts.

The representative diagram maps the implemented foreign-key domains. The complete implementation inventory is in `DATABASE_IMPLEMENTATION.md`; unresolved projection and migration relationships remain intentionally deferred.

