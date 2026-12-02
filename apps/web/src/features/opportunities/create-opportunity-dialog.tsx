import { createProjectRequestSchema } from '@wh/contracts';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { ErrorPanel } from '@/shared/ui/feedback';
import { Field, TextArea, TextInput } from '@/shared/ui/form';
import { useCreateProject } from './api';

/** New opportunity: a name, an optional customer label, then straight to Sources. */
export function CreateOpportunityDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const create = useCreateProject();
  const [name, setName] = useState('');
  const [customerLabel, setCustomerLabel] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string>();

  const close = () => {
    create.reset();
    setNameError(undefined);
    onClose();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createProjectRequestSchema.safeParse({
      name,
      customerLabel: customerLabel || null,
      description: description || null,
    });
    if (!parsed.success) {
      setNameError(
        parsed.error.issues.find((i) => i.path[0] === 'name')?.message ?? 'Check the name',
      );
      return;
    }
    setNameError(undefined);
    create.mutate(parsed.data, {
      onSuccess: (project) => {
        setName('');
        setCustomerLabel('');
        setDescription('');
        onClose();
        void navigate(`/opportunities/${project.id}/sources`);
      },
    });
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="New opportunity"
      description="An opportunity holds the customer's workbooks and the presentations made from them."
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field
          label="Name"
          error={nameError}
          hint="For example: the customer project or tender name"
        >
          {(props) => (
            <TextInput
              {...props}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              autoFocus
              required
            />
          )}
        </Field>
        <Field label="Customer (optional)" hint="Shown to people you share this with">
          {(props) => (
            <TextInput
              {...props}
              value={customerLabel}
              onChange={(e) => setCustomerLabel(e.target.value)}
              maxLength={200}
            />
          )}
        </Field>
        <Field label="Notes (optional)">
          {(props) => (
            <TextArea
              {...props}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
            />
          )}
        </Field>
        {create.isError ? (
          <ErrorPanel error={create.error} title="The opportunity wasn't created" />
        ) : null}
        <div className="flex justify-end gap-2">
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={create.isPending}>
            {create.isPending ? 'Creating…' : 'Create and add a workbook'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
