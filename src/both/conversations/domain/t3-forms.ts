// The fields of what a row of T3 keeps as JSON, each with its types, as they were counted in a database of T3 0.1.18 in
// December 2026. The signs are those of claude-forms.ts. What was seen only in the program and in no database stands last in its line.
import { formsOf } from './claude-forms.ts';

/**
 * What T3 writes itself where a person's words are expected, sign for sign as it stands in the program of T3 0.1.17 and
 * 0.1.18. No field says so, and a new T3 may word any of it another way: then nothing here is found, and its rule in t3.ts is silent.
 */
export const OWN = {
  /** Somebody chose it in the browser, and it goes in front of the text. */
  effort: /^Ultrathink:\s*/i,
  /** The whole text, when somebody sends a file and no word. */
  onlyAttached: '[User attached one or more files without additional text. Respond using the conversation context and the attached files.]',
  /** The whole text, when somebody presses a button, or when a limit is over. */
  goesOn: 'Continue where you left off.',
  /** In front of a plan that an agent made. */
  plan: 'PLEASE IMPLEMENT THIS PLAN:',
  /** In front of what a guest wrote and the person sent on. */
  guest: 'Message from guest ',
  /** In the id of a message, in front of that of the question: it repeats the questions and the answers of a box. */
  boxAnswered: 'async-answer:',
  /** The same for what the person wrote beside a yes or a no. */
  approvalAnswered: 'approval-feedback:',
};

const EACH = 'completedAt:s0 id!:s nativeItemRef:o0 nodeId:s0 ordinal:n parentItemId:s0 providerThreadId:s0 providerTurnId:s0 runId:s0 startedAt:s0 status:s threadId:s title:s0 type!:s updatedAt:s';
const FROM = 'attachments:a context:o createdBy!:s creationSource!:s idleCompaction:s linkedSender:o scheduledTaskId:s senderThreadId:s text!:s workflowScript:b freshContext:b';

/** By the table. */
export const ROWS = formsOf({
  messages: `${FROM} createdAt:s delegatedCompletion:o followsThreadSelection:b id!:s mediaSizes:o nodeId:s0 notification:o role!:s runId:s0 streaming:b threadId:s updatedAt:s askingProviderThreadId:s delivery:s`,
  provider_threads: 'appThreadId:s0 contextUsage:o0 createdAt:s driver:s firstRunOrdinal:n0 forkedFrom:o0 goal:o0 handoffIds:a id!:s lastRunOrdinal:n0 nativeConversationHeadRef:o0 nativeMetadata:o0 nativeThreadRef:o0 ownerNodeId:s0 pendingBackgroundTasks:a providerInstanceId:s providerSessionId:s0 status:s updatedAt:s',
  runs: 'activeAttemptId:s0 checkpointId:s0 completedAt:s0 contextHandoffId:s0 delegatedCompletion:o delegatedTaskId:s explicitQueue:b id!:s manualContinuationOfRunId:s modelSelection:o ordinal:n providerInstanceId:s providerThreadId:s0 queueHeld:b queuePosition:n0 requestedAt:s restartCancelledBackgroundWork:a restartContinuationOfRunId:s rootNodeId:s0 startedAt:s0 status!:s steerWhenReadyRunId:s threadId:s usageLimitContinuationOfRunId:s userMessageId:s workStartedAt:s workspacePreparation:o freshContext:b',
  runtime_requests: 'answers:o attachmentsByQuestionId:o createdAt:s decision:s id!:s kind!:s nativeRequestRef:o0 nodeId:s providerTurnId:s0 resolvedAt:s0 responseCapability:o status:s answeredBy:o feedback:s',
  subagents: 'cancelledRunId:s childThreadId:s0 completedAt:s0 completionDelivery:o completionWake:s createdBy:s driver:s executedModel:s id!:s model:s0 modelSelection:o nativeTaskRef:o0 origin:s parentNodeId:s0 progress:s prompt!:s providerInstanceId:s providerThreadId:s0 remoteChild:o remoteResultRunId:s result:s0 runId:s0 startedAt:s status:s threadId:s title:s0 updatedAt:s workflow:o',
  threads: 'activeOrderAt:s0 activeOrderKey:s0 activeProviderThreadId:s0 archivedAt:s0 autoSettleDisabledAt:s0 branch:s0 branchPullRequest:o0 createdAt:s createdBy:s creationSource:s delegatedFrom:o0 deletedAt:s0 forkedFrom:o0 group:o0 guestShare:o0 handoff:o0 historyOrigin:s id!:s interactionMode:s issues:a lastSnoozeWakeAt:s0 lastTitleRegeneration:o0 lastVisitedAt:s0 launchedFrom:o0 limitRecovery:o0 lineage:o linkOrigin:o linkedPullRequest:o0 modelSelection:o opens:o pinOrderKey:s0 pinnedAt:s0 projectId:s providerInstanceId:s pullRequests:a rollbackFailure:o0 rollbackRequestId:s rollbackUnrestored:o0 runtimeMode:s settledAt:s0 settledOverride:s0 snoozedAt:s0 snoozedUntil:s0 tags:a title!:s titleRegeneration:o0 titleRenamed:b toolOverrides:o unsettledAt:s0 updatedAt:s workflowRun:o worktreePath:s0',
  nodes: 'checkpointScopeId:s0 completedAt:s0 countsForRun:b id!:s kind:s nativeItemRef:o0 parentNodeId:s0 providerThreadId:s0 providerTurnId:s0 rootNodeId:s runId:s0 runtimeRequestId:s0 startedAt:s0 status:s threadId:s',
  checkpoints: 'appRunOrdinal:n0 capturedAt:s files:a id!:s nodeId:s0 ordinalWithinScope:n parentCheckpointId:s0 ref:s runId:s0 scopeId:s status:s threadId:s',
  checkpoint_scopes: 'advancesAppRunCount:b createdAt:s cwd:s id!:s kind:s nodeId:s0 ordinalWithinParent:n parentScopeId:s0 providerThreadId:s0 runId:s0 threadId:s',
  run_attempts: 'attemptOrdinal:n completedAt:s0 id!:s nativeThreadId:s0 providerInstanceId:s providerThreadId:s0 providerTurnId:s0 reason:s rootNodeId:s0 runId:s startedAt:s0 startedModes:o status:s',
  provider_turns: 'completedAt:s0 id!:s model:s0 nativeTurnRef:o0 nodeId:s0 ordinal:n providerThreadId:s runAttemptId:s0 startedAt:s0 status:s tokenUsage:o0 turnTokenUsage:o0',
  provider_sessions: 'capabilities:o createdAt:s cwd:s driver:s extensionStatuses:a id!:s lastError:0 model:s0 providerInstanceId:s startupPhase:s status:s updatedAt:s',
  context_transfers: 'basePoint:0o consumedAt:s0 createdAt:s createdBy:s error:0 id!:s resolution:0o sourcePoint:o0 sourceProviderInstanceId:s0 sourceThreadId:s sourceTokenUsage:o0 status:s targetProviderInstanceId:s0 targetRunId:s0 targetThreadId:s0 type:s updatedAt:s',
  // `history` repeats messages that have rows of their own, under who said them.
  context_handoffs: 'coveredRunOrdinals:o createdAt:s createdByProviderInstanceId:s0 delivery:o0 fromProviderThreadIds:a history:o0 id!:s status:s strategy:s summaryMessageId:s0 summaryText:s0 targetRunId:s0 threadId:s toProviderThreadId:s transferId:s0 updatedAt:s',
  // The fields of the program of T3 0.1.18, for no database that was looked at had a plan.
  plans: 'detailInTurnItem:b explanation:s id!:s kind!:s markdown:s nodeId:s0 reportedByRunId:s runId:s0 status:s steps:a threadId:s',
  // These are columns, as those of a project.
  scheduled_tasks: 'task_id!:s title:s prompt!:s enabled:n schedule_json:s project_id:s thread_id:s0 workspace_strategy_json:s0 model_selection_json:s0 runtime_mode:s interaction_mode:s created_by:s creation_source:s created_at:s updated_at:s next_run_at:s0 last_run_at:s0 last_run_status:s0 last_run_error:s0 run_count:n webhook_token:s0 webhook_secret:s0 last_run_webhook_delivery_id:s0 thread_mode:s0 pending_outcome_thread_id:s0 pending_outcome_message_id:s0 gate_script:s0 send_mode:s0 last_run_queued:n0 created_from_json:s0',
  // T3 keeps a project in columns alone, so these are the row itself.
  projects: 'project_id!:s title:s workspace_root:s scripts_json:s0 created_at:s updated_at:s deleted_at:s0 default_model_selection_json:s0 default_thread_env_mode:s0 favicon_path:s0 auto_pull:n project_icon_json:s0 pinned_at:s0 archived_at:s0 has_custom_title:n tracked_folders_json:s0',
});

/** An entry, by its type. */
export const ITEMS = formsOf({
  approval_request: `${EACH} appName:s fullAccessOverride:s options:a prompt:s pushHooks:o reason:s requestId:s requestKind:s`,
  assistant_message: `${EACH} mediaSizes:o messageId!:s phase:s streaming:b text!:s attachments:a delivery:s`,
  checkpoint: `${EACH} checkpointId:s files:a scopeId:s`,
  command_execution: `${EACH} completionWake:s description:s exitCode:n input!:s monitor:b output:s outputIndicatesFailure:b savedOutputPath:s0 toolNonExecutionKind:s`,
  compaction: `${EACH} afterTokenCount:n beforeTokenCount:n driver:s0 summary:s`,
  dynamic_tool: `${EACH} input!:o output:osa outputExpired:b toolName!:s toolNonExecutionKind:s toolSource:o viewedImageDimensions:o viewedImagePath:s`,
  error: `${EACH} failure:o retry:o`,
  file_change: `${EACH} additions:n changes:a deletions:n diffStr:s fileName!:s newStr:s oldStr:s operation:s`,
  feedback_request: `${EACH} feedbackStatus!:s preview!:o conversationTrace:o`,
  file_search: `${EACH} pattern:s results:a`,
  handoff: `${EACH} contextHandoffId!:s fromModelSelections:a fromProviderInstanceIds!:a fromProviderThreadIds!:a strategy!:s summary:s toModel:s toProviderInstanceId!:s toProviderThreadId!:s`,
  handoff_request: `${EACH} continuationPrompt!:s environmentId:s handoffStatus:s label:s projectId:s`,
  link_request: `${EACH} hint:s linkStatus!:s linkedAccess:s linkedEnvironmentId:s linkedLabel:s reason!:s requestedAccess:s url:s environmentId:s failure:s label:s`,
  notification: `${EACH} detail:s outcome:s source!:o summary:s threads:a`,
  proposed_plan: `${EACH} markdown!:s planId:s streaming:b`,
  reasoning: `${EACH} streaming:b text!:s`,
  run_interrupt_request: `${EACH} message:s stoppedBy:o unresponsiveAt:s`,
  run_interrupt_result: `${EACH} message:s`,
  secret_request: `${EACH} delivery:s label!:s placeholder:s reason:s secretStatus:s url:s`,
  subagent: `${EACH} childThreadId:s0 driver:s origin:s progress:s prompt!:s providerInstanceId:s remoteChild:o result:s0 subagentId:s`,
  system_notice: `${EACH} level:s mcpSignIn:o message:s`,
  todo_list: `${EACH} explanation:s planId:s steps!:a`,
  user_input_request: `${EACH} answeredBy:o questionAnswer:o0 questions!:a requestId:s responseMode:s`,
  user_message: `${EACH} ${FROM} inputIntent:s messageId!:s modelSwitch:o`,
  web_search: `${EACH} patterns:a results:a`,
});

/** A step of a list of tasks, in a plan or in an entry. */
export const STEP = formsOf({ step: 'id:s status:s text!:s' }).get('step');

/** What a message names beside its text, by its kind. In two of them the writer says something. */
export const NAMED: ReadonlySet<unknown> = new Set(['image', 'file', 'terminal', 'element', 'preview-annotation', 'review-comment', 'mention', 'skill', 'thread', 'environment', 'response']);
