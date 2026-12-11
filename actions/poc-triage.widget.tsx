import React from 'react';

import { ActionWidget } from '@dynatrace-sdk/automation-action-utils';
import { AutomationSelect, AutomationTextInput } from '@dynatrace/automation-action-components';
import { FormField, Label, SelectOption } from '@dynatrace/strato-components/forms';

import { DEFAULT_PROBLEM_ID, withDefaultProblemId, type PocTriageInput } from '../ui/app/features/triage/triageInput';

/**
 * 3.7.0 — the form of the "PoC Automation · Triage" action in the Workflows editor: the problem's event id (an expression,
 * by default the trigger's) and the language of the summary.
 */

const PocTriageWidget: ActionWidget<PocTriageInput> = (props) => {
  const { value, onValueChanged } = props;
  // Once, when the form opens: the default it shows becomes the value saved.
  const initialised = React.useRef(false);
  React.useEffect(() => {
    if (initialised.current) return;
    initialised.current = true;
    const filled = withDefaultProblemId(value);
    if (filled !== null) onValueChanged(filled);
  }, [value, onValueChanged]);
  const update = (next: Partial<PocTriageInput>) => onValueChanged({ ...value, ...next });

  return (
    <>
      <FormField>
        <Label>Problem event id</Label>
        <AutomationTextInput value={value.problemId ?? DEFAULT_PROBLEM_ID} onChange={(problemId) => update({ problemId })} />
      </FormField>
      <FormField>
        <Label>Language of the summary</Label>
        <AutomationSelect value={value.language ?? 'en'} onChange={(language) => update({ language: typeof language === 'string' ? language : 'en' })}>
          <SelectOption value="en">English</SelectOption>
          <SelectOption value="pt-BR">Português (Brasil)</SelectOption>
          <SelectOption value="es">Español</SelectOption>
        </AutomationSelect>
      </FormField>
    </>
  );
};

export default PocTriageWidget;
