import {
  initializeBlock,
  useBase,
  useRecords,
  useSession,
  Box,
  Text,
  Heading,
  Button,
  ProgressBar,
  Input,
  SelectButtons,
  Select,
} from '@airtable/blocks/ui';
import React, {useState, useMemo} from 'react';

/* ============================================================
   TABLE NAMES — must match your base exactly
   ============================================================ */
const ACCOUNTS_TABLE_NAME = 'Master Airtable Data: Active TPA Clients';
const TASKS_TABLE_NAME = 'TPA Migration Project Plan';

/* Accounts table fields (the "Important Dates and Details" block —
   change this list to swap which fields show up there) */
const DETAIL_FIELDS = [
  'Group Number(s)',
  'Service Location',
  'Group Type',
  'Member Portal',
  'Original Launch Date',
  'Current Contract Effective Date',
];
const MIGRATION_PM_FIELD = 'Migration PM'; // multipleCollaborators on Accounts

/* Tasks table fields */
const TASK_ACCOUNT_LINK_FIELD = 'Account Name'; // link back to Accounts
const TASK_OWNERSHIP_FIELD = 'Ownership'; // singleSelect: Migration Team / DCM Team
const TASK_MILESTONE_FIELD = 'Milestone';
const TASK_PHASE_FIELD = 'Phase';
const TASK_COMPLETE_FIELD = 'Complete'; // percent (0-1)
const TASK_STATUS_FIELD = 'Status';

/* Editable columns shown in the task grid — matches the reference interface page */
const TASK_COLUMNS = [
  {field: 'Task', type: 'singleLineText'},
  {field: 'Status', type: 'singleSelect'},
  {field: 'Start Date', type: 'date'},
  {field: 'Due Date', type: 'date'},
  {field: 'Actual Completion Date', type: 'date'},
  {field: 'Workstream', type: 'singleSelect'},
  {field: 'Ownership', type: 'singleSelect'},
  {field: 'Notes', type: 'singleLineText'},
];

/* ============================================================ */

function avgPercent(records, field) {
  const vals = records.map((r) => r.getCellValue(field)).filter((v) => v != null);
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function statusCounts(records, field) {
  const counts = {};
  for (const r of records) {
    const s = r.getCellValueAsString(field) || '(none)';
    counts[s] = (counts[s] || 0) + 1;
  }
  return counts;
}

function AccountList({accounts, selectedId, onSelect, filterMode, setFilterMode, currentUserId, pmField}) {
  const visible = useMemo(() => {
    if (filterMode === 'mine') {
      return accounts.filter((a) => {
        const pms = (pmField && a.getCellValue(pmField)) || [];
        return pms.some((p) => p.id === currentUserId);
      });
    }
    return accounts;
  }, [accounts, filterMode, currentUserId, pmField]);

  return (
    <Box width="300px" backgroundColor="#123b36" padding={3} overflow="auto" display="flex" flexDirection="column">
      <Heading textColor="white" size="large">Personify Health</Heading>
      <Text textColor="#9fd8cd" marginBottom={3}>TPA Migration Workspace</Text>

      <Box display="flex" style={{gap: 8}} marginBottom={3}>
        <Button
          variant={filterMode === 'mine' ? 'primary' : 'secondary'}
          onClick={() => setFilterMode('mine')}
        >
          My Projects
        </Button>
        <Button
          variant={filterMode === 'all' ? 'primary' : 'secondary'}
          onClick={() => setFilterMode('all')}
        >
          All
        </Button>
      </Box>

      {visible.map((rec) => {
        const isSelected = rec.id === selectedId;
        return (
          <Box
            key={rec.id}
            onClick={() => onSelect(rec.id)}
            padding={2}
            marginBottom={2}
            borderRadius="6px"
            backgroundColor={isSelected ? 'white' : '#1d4d47'}
            style={{cursor: 'pointer'}}
          >
            <Text textColor={isSelected ? 'black' : 'white'} fontWeight="strong">
              {rec.name}
            </Text>
          </Box>
        );
      })}
      {visible.length === 0 && (
        <Text textColor="#9fd8cd">No accounts to show.</Text>
      )}
    </Box>
  );
}

function ImportantDatesCard({account, accountsTable}) {
  return (
    <Box flex="1" border="default" borderRadius="8px" padding={3}>
      <Heading size="small" marginBottom={2}>Important Dates and Details</Heading>
      {DETAIL_FIELDS.map((fieldName) => {
        const field = accountsTable.getFieldByNameIfExists(fieldName);
        if (!field) return null;
        return (
          <Box key={fieldName} display="flex" justifyContent="space-between" paddingY={1} borderBottom="thick">
            <Text textColor="light">{fieldName}</Text>
            <Text fontWeight="strong">{account.getCellValueAsString(field) || '—'}</Text>
          </Box>
        );
      })}
    </Box>
  );
}

function ProgressCard({tasks, tasksTable}) {
  const completeField = tasksTable.getFieldByNameIfExists(TASK_COMPLETE_FIELD);
  const statusField = tasksTable.getFieldByNameIfExists(TASK_STATUS_FIELD);
  const avg = completeField ? avgPercent(tasks, completeField) : 0;
  const counts = statusField ? statusCounts(tasks, statusField) : {};

  return (
    <Box flex="1" border="default" borderRadius="8px" padding={3}>
      <Heading size="small" marginBottom={2}>Progress</Heading>
      <ProgressBar progress={avg} />
      <Text marginTop={1} marginBottom={2}>{Math.round(avg * 100)}% average complete · {tasks.length} tasks</Text>
      {Object.entries(counts).map(([status, count]) => (
        <Box key={status} display="flex" justifyContent="space-between" paddingY={1}>
          <Text>{status}</Text>
          <Text fontWeight="strong">{count}</Text>
        </Box>
      ))}
    </Box>
  );
}

function EditableCell({record, table, fieldName, type}) {
  const field = table.getFieldByNameIfExists(fieldName);
  const [saving, setSaving] = useState(false);
  if (!field) return <Text>—</Text>;

  async function save(newValue) {
    setSaving(true);
    try {
      await table.updateRecordAsync(record, {[field.id]: newValue});
    } finally {
      setSaving(false);
    }
  }

  if (type === 'singleSelect') {
    const choices = (field.options && field.options.choices) || [];
    return (
      <Select
        options={[{value: '', label: '—'}, ...choices.map((c) => ({value: c.name, label: c.name}))]}
        value={record.getCellValueAsString(field)}
        onChange={(newValue) => save(newValue || null)}
        disabled={saving}
        size="small"
      />
    );
  }
  if (type === 'date') {
    return (
      <Input
        type="text"
        value={record.getCellValueAsString(field)}
        onChange={(e) => save(e.target.value || null)}
        size="small"
        placeholder="MM/DD/YYYY"
      />
    );
  }
  // plain text
  return (
    <Input
      value={record.getCellValueAsString(field)}
      onChange={(e) => save(e.target.value)}
      size="small"
    />
  );
}

function TaskGroup({title, tasks, tasksTable}) {
  const completeField = tasksTable.getFieldByNameIfExists(TASK_COMPLETE_FIELD);
  const avg = completeField ? avgPercent(tasks, completeField) : 0;
  const [open, setOpen] = useState(true);

  return (
    <Box marginBottom={3} border="default" borderRadius="8px" overflow="hidden">
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        padding={2}
        backgroundColor="#f0f0f0"
        style={{cursor: 'pointer'}}
        onClick={() => setOpen(!open)}
      >
        <Text fontWeight="strong">{open ? '▾' : '▸'} {title} ({tasks.length})</Text>
        <Box display="flex" alignItems="center" style={{gap: 8, width: 160}}>
          <ProgressBar progress={avg} />
          <Text>{Math.round(avg * 100)}%</Text>
        </Box>
      </Box>
      {open && (
        <Box padding={2} overflow="auto">
          <Box display="flex" borderBottom="thick" paddingY={1}>
            {TASK_COLUMNS.map((c) => (
              <Box key={c.field} flex="1" minWidth="140px">
                <Text fontWeight="strong">{c.field}</Text>
              </Box>
            ))}
          </Box>
          {tasks.map((t) => (
            <Box key={t.id} display="flex" paddingY={1} borderBottom="default" alignItems="center">
              {TASK_COLUMNS.map((c) => (
                <Box key={c.field} flex="1" minWidth="140px" paddingRight={2}>
                  <EditableCell record={t} table={tasksTable} fieldName={c.field} type={c.type} />
                </Box>
              ))}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

function TaskBlock({tasks, tasksTable}) {
  const ownershipField = tasksTable.getFieldByNameIfExists(TASK_OWNERSHIP_FIELD);
  const milestoneField = tasksTable.getFieldByNameIfExists(TASK_MILESTONE_FIELD);
  const phaseField = tasksTable.getFieldByNameIfExists(TASK_PHASE_FIELD);

  const ownershipOptions = useMemo(() => {
    const opts = new Set(['All']);
    if (ownershipField && ownershipField.options && ownershipField.options.choices) {
      ownershipField.options.choices.forEach((c) => opts.add(c.name));
    }
    return Array.from(opts);
  }, [ownershipField]);

  const [ownerFilter, setOwnerFilter] = useState('All');

  const filtered = useMemo(() => {
    if (ownerFilter === 'All' || !ownershipField) return tasks;
    return tasks.filter((t) => t.getCellValueAsString(ownershipField) === ownerFilter);
  }, [tasks, ownerFilter, ownershipField]);

  const grouped = useMemo(() => {
    const byMilestone = {};
    for (const t of filtered) {
      const m = milestoneField ? t.getCellValueAsString(milestoneField) || '(No Milestone)' : '(No Milestone)';
      const p = phaseField ? t.getCellValueAsString(phaseField) || '(No Phase)' : '(No Phase)';
      byMilestone[m] = byMilestone[m] || {};
      byMilestone[m][p] = byMilestone[m][p] || [];
      byMilestone[m][p].push(t);
    }
    return byMilestone;
  }, [filtered, milestoneField, phaseField]);

  return (
    <Box border="default" borderRadius="8px" padding={3}>
      <Box display="flex" justifyContent="space-between" alignItems="center" marginBottom={2}>
        <Heading size="small">Tasks ({filtered.length})</Heading>
        <SelectButtons
          value={ownerFilter}
          onChange={(v) => setOwnerFilter(v)}
          options={ownershipOptions.map((o) => ({value: o, label: o}))}
          size="small"
        />
      </Box>

      {Object.entries(grouped).map(([milestone, phases]) => (
        <Box key={milestone} marginBottom={4}>
          <Heading size="xsmall" marginBottom={2}>{milestone}</Heading>
          {Object.entries(phases).map(([phase, phaseTasks]) => (
            <TaskGroup key={phase} title={phase} tasks={phaseTasks} tasksTable={tasksTable} />
          ))}
        </Box>
      ))}
      {filtered.length === 0 && <Text>No tasks match this filter.</Text>}
    </Box>
  );
}

function ProjectPlanApp() {
  const base = useBase();
  const session = useSession();
  const accountsTable = base.getTableByNameIfExists(ACCOUNTS_TABLE_NAME);
  const tasksTable = base.getTableByNameIfExists(TASKS_TABLE_NAME);

  const [selectedId, setSelectedId] = useState(null);
  const [filterMode, setFilterMode] = useState('all');

  if (!accountsTable || !tasksTable) {
    return (
      <Box padding={4}>
        <Text>
          Could not find tables named "{ACCOUNTS_TABLE_NAME}" and "{TASKS_TABLE_NAME}".
          Check the constants at the top of index.js match your base exactly.
        </Text>
      </Box>
    );
  }

  const accounts = useRecords(accountsTable);
  const allTasks = useRecords(tasksTable);

  const pmField = accountsTable.getFieldByNameIfExists(MIGRATION_PM_FIELD);
  const taskAccountLinkField = tasksTable.getFieldByNameIfExists(TASK_ACCOUNT_LINK_FIELD);

  const selected = accounts.find((a) => a.id === selectedId) || accounts[0];

  const projectTasks = useMemo(() => {
    if (!selected || !taskAccountLinkField) return [];
    return allTasks.filter((t) => {
      const links = t.getCellValue(taskAccountLinkField) || [];
      return links.some((l) => l.id === selected.id);
    });
  }, [allTasks, selected, taskAccountLinkField]);

  return (
    <Box display="flex" style={{height: '100vh'}}>
      <AccountList
        accounts={accounts}
        selectedId={selected && selected.id}
        onSelect={setSelectedId}
        filterMode={filterMode}
        setFilterMode={setFilterMode}
        currentUserId={session.currentUser && session.currentUser.id}
        pmField={pmField}
      />
      <Box flex="auto" padding={4} overflow="auto">
        {selected ? (
          <>
            <Heading size="xlarge" marginBottom={3}>{selected.name}</Heading>
            <Box display="flex" style={{gap: 16}} marginBottom={3}>
              <ImportantDatesCard account={selected} accountsTable={accountsTable} />
              <ProgressCard tasks={projectTasks} tasksTable={tasksTable} />
            </Box>
            <TaskBlock tasks={projectTasks} tasksTable={tasksTable} />
          </>
        ) : (
          <Text>Select an account from the left</Text>
        )}
      </Box>
    </Box>
  );
}

initializeBlock(() => <ProjectPlanApp />);
