import * as React from "react";

import type { Dayjs } from "dayjs";

import { putRowInCachedLists, useDatabaseMutation } from "@bcl32/hooks/useDatabaseMutation";
import { Button } from "@bcl32/utils/Button";
import type { ModelAttribute, ModelData } from "@bcl32/data-utils";

import { toast } from "sonner";
import { FormElement, canRenderFormElement, type FormData } from "./FormElement";
import { useFieldRegistry, useFieldResolver } from "./fields/registry";
import { changedFields } from "./_diff";
import { fieldErrors, normaliseNumbers, useParseErrors } from "./numberFields";

type EditModelData = ModelData & { update_api_url: string };

interface ObjData extends FormData {
  id: string | number;
}

interface EditModelFormProps {
  ModelData: EditModelData;
  query_invalidation: string[];
  obj_data: ObjData;
  processing_function?: () => void;
  onSuccess?: (formData: FormData, objData: ObjData) => void;
  onClose?: () => void;
}

export function EditModelForm({
  ModelData,
  query_invalidation,
  obj_data,
  onSuccess,
  onClose,
  ...props
}: EditModelFormProps) {
  // Numbers as numbers on both sides of the diff: a Decimal loads as "12.50"
  // and a retyped 12.5 must not count as a change.
  const baseline = React.useMemo(
    () => normaliseNumbers(obj_data, ModelData.model_attributes),
    [obj_data, ModelData],
  );
  const [formData, setFormData] = React.useState<FormData>(baseline);
  const { parseErrors, onFieldError } = useParseErrors();
  const errors = fieldErrors(ModelData.model_attributes, formData, parseErrors);
  // A FieldRegistryProvider above (e.g. around a DataTable) can add types.
  const registry = useFieldRegistry<ModelAttribute>();
  const resolve = useFieldResolver<ModelAttribute>();

  function change_datetime(value: Dayjs | null, name: string) {
    setFormData((prevFormData) => {
      return {
        ...prevFormData,
        [name]: value,
      };
    });

    const element = document.getElementById("input_" + name);
    if (element && value) {
      element.innerText = value.format("MMM, D YYYY - h:mma");
    }
  }

  // Only the attributes the user actually changed — keeps the PATCH minimal
  // and avoids re-sending unchanged (or heavy read-only) fields.
  const patchBody = React.useMemo(
    () => changedFields(formData, baseline),
    [formData, baseline],
  );

  async function update_entry() {
  if (Object.keys(errors).length > 0) {
    toast.error("Fix the highlighted fields first");
    return;
  }
    if (Object.keys(patchBody).length === 0) {
      toast.info("No changes to save");
      onClose?.();
      return;
    }
    props.processing_function?.();
    await mutation_update_entry.mutate();
  }

  // `update_answers_list_row`: the entity's PATCH answers with the row as its
  // lists carry it (the fields they share agree). The answer then goes into
  // every cached list holding the row, and those are left stale rather than
  // downloaded again to show one edit; roll-ups and detail reads are still
  // invalidated. Without the flag every key is invalidated, as before.
  const mutation_update_entry = useDatabaseMutation(
    ModelData.update_api_url + "/" + obj_data.id,
    patchBody,
    query_invalidation,
    "PATCH",
    ModelData.update_answers_list_row === true
      ? { onAnswer: (row, queryClient) => putRowInCachedLists(queryClient, query_invalidation, row) }
      : undefined,
  );

  React.useEffect(() => {
    if (mutation_update_entry.isSuccess) {
      toast.success("Entry updated");
      onClose?.();
      onSuccess?.(formData, obj_data);
    }
  }, [mutation_update_entry.isSuccess]);

  return (
    <div className="space-y-6 max-h-[70vh] overflow-y-auto">
      <form className="grid grid-cols-2 gap-x-6 gap-y-3">
        {ModelData.model_attributes
          .filter((entry) => entry.editable && canRenderFormElement(entry, registry, resolve))
          .map((entry) => (
            <FormElement
              key={entry.name}
              entry_data={entry}
              change_datetime={change_datetime}
              formData={formData}
              setFormData={setFormData}
              fieldError={errors[entry.name]}
              onFieldError={onFieldError}
            />
          ))}
      </form>

      <div className="pt-2 border-t">
        <Button variant="default" onClick={update_entry}>
          Update
        </Button>

        {mutation_update_entry.isPending && (
          <p className="text-sm text-muted-foreground mt-2">Editing Entry...</p>
        )}
        {mutation_update_entry.isError && (
          <div className="text-sm text-red-600 mt-2">
            An error occurred: {mutation_update_entry.error?.message}
          </div>
        )}
        {mutation_update_entry.isSuccess && !onClose && (
          <div className="text-sm text-green-600 mt-2">Entry Edited!</div>
        )}
      </div>
    </div>
  );
}
