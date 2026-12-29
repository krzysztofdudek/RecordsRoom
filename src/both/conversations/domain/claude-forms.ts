// The fields of each kind of line, as they were seen in December 2026, each with the types it had: a text (s), a number (n), a
// boolean (b), an object (o), a list (a) or null (0). One with a ! has to be there. What is not here, or has another type, is
// strange: a new name may hold what a person wrote. So a field is added only when it was seen, and with what it holds.
export type Form = ReadonlyMap<string, { types: string; needed: boolean }>;

const form = (fields: string): Form => new Map(fields.split(' ').map((one) => {
  const [name = '', types = ''] = one.split(':');
  return [name.replace('!', ''), { types, needed: name.endsWith('!') }];
}));
export const formsOf = (all: Record<string, string>): ReadonlyMap<unknown, Form> => new Map(Object.entries(all).map(([kind, fields]) => [kind, form(fields)]));
const typeOf = (said: unknown) => said === null ? '0' : Array.isArray(said) ? 'a' : (typeof said).charAt(0);

export const isObject = (said: unknown) => typeOf(said) === 'o';
/** Whether this is an object, each of its fields is known, and none that it needs is missing. */
export const fits = (said: unknown, known: Form | undefined) => known !== undefined && isObject(said)
  && Object.entries(said as object).every(([name, value]) => known.get(name)?.types.includes(typeOf(value)))
  && [...known].every(([name, { needed }]) => !needed || Object.hasOwn(said as object, name));
/** Whether somebody's words may stand in it. A sign, a number, a time, a path or an address has no blank in it, and no letter beyond ASCII. */
export const mayHoldWords = (said: unknown): boolean => {
  if (typeof said === 'string') return /[^\x21-\x7e]/.test(said);
  if (said === null || typeof said !== 'object') return false;
  // Words may be the name of a field too.
  return (Array.isArray(said) ? said : Object.entries(said).flat()).some(mayHoldWords);
};

/** Without those of its fields that are not known here, and these alone. */
export function apartFrom(said: object, known: Form | undefined) {
  const { mine = [], news = [] } = Object.groupBy(Object.entries(said), ([name]) => known?.has(name) ? 'mine' : 'news');
  return { mine: Object.fromEntries(mine), news: Object.fromEntries(news) };
}
/** Whether something that does not fit may hold what was said. Each release brings new fields, and one in which no word can stand hides nothing from anybody who searches. */
export function hides(said: unknown, known: Form | undefined) {
  if (fits(said, known)) return false;
  if (!isObject(said)) return true;
  const { mine, news } = apartFrom(said as object, known);
  return !fits(mine, known) || mayHoldWords(news);
}

const EACH = 'cwd:s dataFlowOn:b entrypoint:s gitBranch:s isSidechain:b session_id:s sessionId:s sessionKind:s slug:s timestamp:s type:s userType:s version:s';
const SYSTEM = `${EACH} content:s isMeta:b level:s parentUuid:s0 subtype!:s uuid:s`;
const QUEUE = 'operation!:s sessionId:s timestamp:s type:s';
/** Of these kinds no field was seen beside what every line has. Whatever else stands in one is judged by whether it may hold words. */
const BARE = `${EACH} uuid:s parentUuid:s0`;
const BARE_SYSTEM = `${BARE} subtype!:s level:s isMeta:b`;
export const ARTIFACT = form(BARE);
/** By the type of the line, and of a note of the system or of the queue by its kind too. */
export const LINES = formsOf({
  'agent-name': 'agentName!:s sessionId:s type:s',
  'history-suppression': BARE,
  relocated: BARE,
  'worktree-state': BARE,
  launched: BARE,
  'continued-in': BARE,
  'fork-context-ref': BARE,
  bridge_status: BARE,
  agents_killed: BARE,
  'system/bridge_status': BARE_SYSTEM,
  'system/agents_killed': BARE_SYSTEM,
  result: `${BARE} result:soa`,
  started: `${BARE} label:s`,
  'system/scheduled_task_fire': `${SYSTEM} prompt:s`,
  'ai-title': 'aiTitle!:s sessionId:s type:s',
  'api-request': 'agentId:s base:s cacheControl:a echoWireToolInputs:b id:s keep:n params:o querySource:s requestDigest:s sessionId:s shapeHash:s tail:a thread:o timestamp:s type:s version:s',
  'api-request-blob': 'agentId:s hash:s message!:o sessionId:s type:s',
  'api-request-route': 'credential:s provider:s sessionId:s type:s',
  'api-request-shape': 'agentId:s sessionId:s shape:o shapeHash:s timestamp:s type:s version:s',
  assistant: `${EACH} advisorModel:s agentId:s apiBlockIndex:n apiError:s apiErrorParams:o apiErrorStatus:n apiErrorType:s attributionAgent:s attributionMcpServer:s attributionMcpTool:s attributionPlugin:s attributionSkill:s effort:s error:s failedResponseHadNoToolCall:b isApiErrorMessage:b madeBy:s message!:o parentUuid:s perTurnEffort:s0 promptCacheRequested:s quotaLimits:o refusedMessageId:s refusingModel:s requestId:s requestRef:s requestedModel:s staysIfReplyIsCut:b supersedesLimitRefusals:a thinkingDisplay:s thinkingDurationMs:n toolInputStreamMs:n toolLimits:o uuid!:s wireIngestContext:o wireToolInputs:o`,
  'atis-latch': 'atis:s sessionId:s type:s',
  attachment: `${EACH} agentId:s attachment!:o parentUuid:s0 placement:s rendered:a renderedBesideToolResult:b renderedInHumanTurn:a renderedRole:s skillDenies:a toolLimits:o uuid!:s`,
  'bridge-session': 'bridgeSessionId:s lastSequenceNum:n noHistoryBackfill:b ownerAccountUuid:s ownerOrganizationUuid:s sessionId:s type:s',
  'call-started': 'input:o lastRowUuid:s name:s promptUuid:s sessionId:s timestamp:s toolUseId!:s type:s',
  'cost-state': 'hasUnknownModelCost:b modelUsage:o sessionId:s startTime:n totalAPIDuration:n totalAPIDurationWithoutRetries:n totalCostUSD:n totalDuration:n totalLinesAdded:n totalLinesRemoved:n totalToolDuration:n type:s',
  'custom-title': 'customTitle!:s sessionId:s type:s',
  'data-flow-incomplete': 'agentId:s codes:a sessionId:s type:s v:n',
  'data-flow-records': 'agentId:s delta:o records:a sessionId:s snapshot:b type:s v:n',
  'derived-from': 'sessionId:s sessions:a type:s v:n',
  'file-history-delta': 'backup:o messageId:s snapshotMessageId:s timestamp:s trackingPath:s type:s',
  'file-history-snapshot': 'isSnapshotUpdate:b messageId:s snapshot:o type:s',
  'frame-link': 'artifactCount:n frameUrl:s path:s sessionId:s timestamp:s title:s type:s',
  'last-prompt': 'lastPrompt!:s leafUuid:s sessionId:s type:s',
  mode: 'mode:s sessionId:s type:s',
  'permission-mode': 'permissionMode:s sessionId:s type:s',
  'pr-link': 'prNumber:n prRepository:s prUrl:s sessionId:s timestamp:s type:s',
  'queue-operation/dequeue': QUEUE,
  'queue-operation/enqueue': `${QUEUE} content:s`,
  'queue-operation/remove': `${QUEUE} commandUuid:s content!:s deliveryId:s reason:s`,
  'session-owner': 'accountUuid:s organizationUuid:s sessionId:s type:s via:s',
  'system/api_error': `${SYSTEM} error:o maxRetries:n retryAttempt:n retryInMs:n source:s`,
  'system/away_summary': SYSTEM,
  'system/compact_boundary': `${SYSTEM} compactMetadata:o logicalParentUuid:s`,
  'system/informational': SYSTEM,
  'system/local_command': `${SYSTEM} commandRun:o content!:s`,
  'system/model_refusal_no_fallback': `${SYSTEM} apiRefusalCategory:s apiRefusalExplanation:s originalModel:s refusedUserMessageUuid:s0 requestId:s`,
  'system/stop_hook_summary': `${SYSTEM} failedHookErrorIndexes:a hasOutput:b hookAdditionalContext:a hookCount:n hookErrors:a hookInfos:a preventedContinuation:b stopReason:s toolUseID:s`,
  'system/turn_duration': `${SYSTEM} durationMs:n messageCount:n pendingBackgroundAgentCount:n pendingWorkflowCount:n`,
  'tools-used': 'sessionId:s tools:a type:s',
  user: `${EACH} agentId:s brief:s carriesOnTurnOf:s commandTextBlocks:o droppedPromptUuids:a executedInput:o holdsPersonsWords:b hookFeedback:o hookKinds:a hookText:b hookTextLead:s imagePasteIds:a interruptedByCancel:b isCompactSummary:b isMeta:b isVirtual:b isVisibleInTranscriptOnly:b mcpCallNotReadOnly:s mcpMeta:o mergedSendUuids:a message!:o noCommandRan:b origin:o ownNote:b parentUuid:s0 permissionDecision:o permissionMode:s promptId:s promptSource:s queueSkipAttachments:b queueTranscriptOnly:b refusalRetry:b refusedMessageId:s rowSource:s sandboxed:b sentAtMs:n skillDenies:a sourceToolAssistantUUID:s sourceToolUseID:s summarizedTurnPromptUuids:a textAuthors:a toolCallEnded:s toolDenialBeforeRun:b toolDenialKind:s toolDenialUnanswered:s toolInputInvalid:b toolLimits:o toolResultFileRefusal:o toolResultForClaude:a toolResultParts:a toolResultRemedy:o toolResultScreened:b toolResultWriteKind:s toolUseResult:soa turnAttributionKey:s turnCompanion:b turnOrigin:s turnPosition:o turnPromptId:s uuid!:s`,
});

export const MESSAGES = formsOf({
  'api-request-blob': 'clear_at:s content!:sa output_config:o role!:s',
  assistant: 'container:0 content!:a context_management:0 diagnostics:o0 id:s input_transformations:a model:s role!:s stop_details:o0 stop_reason:s0 stop_sequence:s0 type:s usage:o',
  user: 'content!:sa role!:s',
});
export const USAGE = form('cache_creation:o cache_creation_input_tokens:n cache_read_input_tokens:n fallback_credit:0 inference_geo:s0 input_tokens:n iterations:a0 output_tokens:n output_tokens_details:o0 server_tool_use:o service_tier:s0 speed:s0');

export const ATTACHMENTS = formsOf({
  agent_listing_delta: 'addedLines:a addedTypes:a builtInPluginTypes:a builtInTypes:a isInitial:b removedTypes:a showConcurrencyNote:b type:s',
  auto_mode: 'autoModeConsentFlow:b bashFirst:b bashFirstSteer:s bypass:b carried:b finishExposedWork:b steerOnly:b type:s',
  bash_output_audience_note: 'toolUseID:s type:s',
  batching_reminder_sent: 'clearAt:s model:s text:s type:s',
  date_change: 'type:s',
  opened_file_in_ide: 'type:s',
  thinking_stripped: 'type:s',
  diagnostics: 'type:s',
  command_permissions: 'allowedTools:a disallowedTools:a type:s',
  compact_file_reference: 'displayPath:s filename:s pathOnly:b type:s',
  credential_org: 'organizationUuid:s type:s',
  critical_system_reminder: 'content:s onlyAsSystemMessage:b slowTurn:b type:s',
  date: 'changed:b date:s staleToolResults:b type:s',
  deferred_tools_delta: 'addedLines:a addedNames:a causeNeutral:b failedMcpServers:a loadedBeforeSummaryNames:a loadedNames:a needsAuthMcpServers:a needsAuthRedials:a pendingMcpServers:a readdedNames:a removedByBlock:a removedNames:a replacedNames:a restoredNames:a retractedTools:a surfacedDefinitions:a surfacedNames:a tellsReplacedAreGone:b type:s wireHiddenNames:a',
  deferred_tools_record: 'entries:a nameOnlyAnnouncements:a toolInputCopies:a type:s',
  dynamic_skill: 'displayPath:s skillDir:s skillNames:a type:s',
  edited_text_file: 'filename:s rereadEntry:o snippet:s type:s',
  environment: 'changes:a snapshot:o type:s',
  file: 'content!:o displayPath:s filename:s savedCopyFraming:o type:s',
  hook_additional_context: 'content:a hookEvent:s hookKinds:a hookName:s isStartup:b toolUseID:s type:s',
  hook_blocking_error: 'blockingError:o hookEvent:s hookKinds:a hookName:s toolUseID:s type:s',
  hook_cancelled: 'command:s durationMs:n hookEvent:s hookName:s timedOut:b timeoutMs:n toolUseID:s type:s',
  hook_non_blocking_error: 'command:s durationMs:n exitCode:n hookEvent:s hookName:s stderr:s stdout:s toolUseID:s type:s',
  hook_success: 'command:s content:s durationMs:n exitCode:n hookEvent:s hookKinds:a hookName:s stderr:s stdout:s toolUseID:s type:s',
  hook_system_message: 'content:s hookEvent:s hookName:s toolUseID:s type:s',
  instructions: 'changed:b files:a reason:s removed:a sendAgain:b type:s',
  invoked_skills: 'reloadTexts:a skills:a skillsToReload:a type:s',
  max_turns_reached: 'exitCommitted:b maxTurns:n turnCount:n type:s',
  mcp_instructions_delta: 'addedBlocks:a addedNames:a removedNames:a type:s',
  model: 'identity:o text:s type:s',
  nested_memory: 'content:o displayPath:s path:s type:s',
  prompt_snapshot: 'cliPrefix:s contextRendering:s cutAtBoundary:b echoWireToolInputs:b inlineTools:b keptReminders:b leadingTools:a reminderFold:b systemPrompt:a systemTurns:b toolChangeHeader:b tools:a type:s',
  queued_command: 'commandMode:s delivery_id:s inlinedImagePaths:a origin:o prompt!:sa rowSource:s runId:s source_uuid:s timestamp:s toolsUsedDelta:a type:s usage:o',
  read_truncation_notice: 'banner:s toolUseID:s type:s',
  remote_session_change: 'commit:s managedCommit:b managedPr:b pr:s sendUserFileHint:b type:s url:s0',
  session_context: 'changed:b context:o reason:s type:s',
  silent_turn_reminder: 'text:s type:s',
  skill_mention: 'skillName:s type:s',
  skill_listing: 'content:s digests:a isInitial:b names:a skillCount:n type:s',
  structured_output: 'data:o toolUseID:s type:s',
  task_reminder: 'content:a itemCount:n type:s',
  task_status: 'canContinueAgent:b deltaSummary:s0 description:s outputFilePath:s shell:o status:s taskId:s taskType:s type:s',
  thinking_drop: 'blockHashes:a clientChange:o firstReportForThreadInProcess:b model:s newlyDropped:o querySource:s requestId:s thinkingBlocksSent:n thinkingTurnsSent:n type:s',
  total_tokens_reminder: 'text:s type:s',
  ultrathink_effort: 'type:s',
});
/** An entry of the agent's list of tasks. What stands in `blocks` and `blockedBy` was never seen. */
export const TASK = form('activeForm:s blockedBy:a blocks:a description:s id!:s status:s subject:s');
/** What stands in an attached file, and in the file in it. */
export const NAMED_FILE = form('file!:o type:s');
export const FILE = form('content!:s filePath:s numLines:n startLine:n totalLines:n');

const TEXT = 'text!:s type:s';
const PICTURE = 'source!:o type:s';
export const BLOCKS = formsOf({
  text: TEXT,
  thinking: 'signature:s thinking!:s type:s',
  redacted_thinking: 'data!:s type:s',
  tool_use: 'caller:o id!:s input!:o name:s type:s',
  tool_result: 'content!:sa is_error:b tool_use_id!:s type:s',
  image: PICTURE,
  document: PICTURE,
  tool_addition: 'tool:o type:s',
  tool_removal: 'tool:o type:s',
});
/** Those that a result may have. */
export const IN_A_RESULT = formsOf({ text: TEXT, image: PICTURE, document: PICTURE, tool_reference: 'tool_name:s type:s' });
export const SOURCE = form('data!:s media_type:s type:s');
