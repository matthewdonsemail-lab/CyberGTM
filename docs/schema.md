# The schema

Written by `bun run schema:build` from `schema.yaml`. Do not edit by hand.

## campaigns

| column | type | notes |
| --- | --- | --- |
| id | text | primary key |
| name | text |  |
| goal | text | default '' |
| phrase | text | default '' |
| status | text | one of active, paused, done; default active |
| created_at | integer |  |

## campaign_steps

| column | type | notes |
| --- | --- | --- |
| campaign_id | text | ref campaigns.id |
| n | integer |  |
| act | text |  |
| step | text |  |
| tools | text |  |
| done_when | text |  |
| done_at | integer | default NULL |

Primary key: campaign_id, n

## campaign_searches

| column | type | notes |
| --- | --- | --- |
| id | integer | primary key |
| campaign_id | text | ref campaigns.id |
| text | text |  |
| source | text | one of hand, savant; default hand |
| picked_by_snap | boolean | default 0 |
| last_run_at | integer | default 0 |
| hits | integer | default 0 |
| good_hits | integer | default 0 |

## runs

| column | type | notes |
| --- | --- | --- |
| id | integer | primary key |
| campaign_id | text | default '' |
| kind | text |  |
| status | text | default 'running' |
| started_at | integer |  |
| ended_at | integer | default 0 |

## queue

| column | type | notes |
| --- | --- | --- |
| seq | integer | primary key |
| campaign_id | text | default '' |
| run_id | integer | default 0 |
| step_n | integer | default 0 |
| kind | text | one of search, snap_judge, profile_read, savant_searches, savant_rank, draft, voice_check, approve, reply_send, dm_send, follow, watch, queue |
| state | text | one of queued, running, done, failed, blocked, held, cancelled; default queued |
| lead_id | text | default '' |
| payload | text | default '{}' |
| attempts | integer | default 0 |
| due_at | integer | default 0 |
| created_at | integer |  |
| claimed_at | integer | default 0 |
| finished_at | integer | default 0 |
| note | text | default '' |

## steps

| column | type | notes |
| --- | --- | --- |
| seq | integer | primary key |
| run_id | integer | default 0 |
| queue_seq | integer | default 0 |
| campaign_id | text | default '' |
| lead_id | text | default '' |
| kind | text | one of search, snap_judge, profile_read, savant_searches, savant_rank, draft, voice_check, approve, reply_send, dm_send, follow, watch, queue |
| tool | text |  |
| request | text | default '{}' |
| response | text | default '{}' |
| external_id | text | default '' |
| ms | integer | default 0 |
| tokens_in | integer | default 0 |
| tokens_out | integer | default 0 |
| cost_usd | real | default 0 |
| state | text | one of ok, refused, lost, failed; default ok |
| at | integer |  |

## sequences

| column | type | notes |
| --- | --- | --- |
| id | text | primary key |
| campaign_id | text | ref campaigns.id |
| lead_id | text | ref accounts.id |
| goal | text | default '' |
| state | text | default 'active' |
| created_at | integer |  |

## sequence_steps

| column | type | notes |
| --- | --- | --- |
| sequence_id | text | ref sequences.id |
| ord | integer |  |
| kind | text | one of search, snap_judge, profile_read, savant_searches, savant_rank, draft, voice_check, approve, reply_send, dm_send, follow, watch, queue |
| text | text | default '' |
| due_at | integer | default 0 |
| state | text | default 'planned' |
| approved_by | text | default '' |
| approved_hash | text | default '' |
| sent_at | integer | default 0 |
| external_id | text | default '' |

Primary key: sequence_id, ord

## Enums

- **campaign_status**: active, paused, done
- **queue_state**: queued, running, done, failed, blocked, held, cancelled
- **step_state**: ok, refused, lost, failed
- **step_kind**: search, snap_judge, profile_read, savant_searches, savant_rank, draft, voice_check, approve, reply_send, dm_send, follow, watch, queue
- **search_source**: hand, savant
