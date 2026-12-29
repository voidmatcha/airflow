/*!
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import { useEffect, useRef, useState } from "react";

import { Input, Button, Box, Spacer, HStack, Field, Heading, Stack, VStack, Spinner } from "@chakra-ui/react";
import { Select } from "chakra-react-select";
import { useForm, Controller } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { FiSave } from "react-icons/fi";

import { Accordion } from "src/system-components";

import { ErrorAlert } from "src/components/ErrorAlert";
import { FlexibleForm } from "src/components/FlexibleForm";
import { JsonEditor } from "src/components/JsonEditor";
import { TeamSelector } from "src/components/TeamSelector.tsx";

import { useConfig } from "src/queries/useConfig.tsx";
import { useConnectionTypeMeta } from "src/queries/useConnectionTypeMeta";
import { buildConf, useParamStore } from "src/queries/useParamStore";
import { formatJsonText, isIntegerArray, isIntegerText, jsonFields } from "src/utils/formatJsonText";

import StandardFields from "./ConnectionStandardFields";
import type { ConnectionBody } from "./Connections";

type AddConnectionFormProps = {
  readonly error: unknown;
  readonly initialConnection: ConnectionBody;
  readonly isEditMode?: boolean;
  readonly isPending: boolean;
  readonly mutateConnection: (requestBody: ConnectionBody) => void;
  readonly repairExtra?: boolean;
};

const ConnectionForm = ({
  error,
  initialConnection,
  isEditMode = false,
  isPending,
  mutateConnection,
  repairExtra = false,
}: AddConnectionFormProps) => {
  const [repairedExtra, setRepairedExtra] = useState<string>();
  const initialExtra = repairedExtra ?? initialConnection.extra;
  const repairing = repairExtra && repairedExtra === undefined;
  const [jsonError, setJsonError] = useState<string>();
  const {
    formattedData: connectionTypeMeta,
    hookNames: hookNameMap,
    isPending: isMetaPending,
    keysList: connectionTypes,
  } = useConnectionTypeMeta();
  const { conf, fields, setConf } = useParamStore("connection");
  const {
    control,
    formState: { isDirty, isValid },
    handleSubmit,
    setValue,
    watch,
  } = useForm<ConnectionBody>({
    defaultValues: initialConnection,
    mode: "onBlur",
  });

  const { t: translate } = useTranslation(["admin", "common", "components"]);
  const selectedConnType = watch("conn_type"); // Get the selected connection type
  const standardFields = connectionTypeMeta[selectedConnType]?.standard_fields ?? {};
  const paramsDic = { paramsDict: connectionTypeMeta[selectedConnType]?.extra_fields ?? {} };
  const jsonEdited = useRef(false);
  const [explicitlyEmpty, setExplicitlyEmpty] = useState<boolean>();
  // FlexibleForm populates provider defaults even when the saved connection has no extra.
  // Rendering those fields alone must not mark the connection as edited.
  const extra =
    (isEditMode || initialConnection.conn_type !== "") &&
    (explicitlyEmpty ?? initialExtra === "{}") &&
    conf === buildConf(paramsDic.paramsDict)
      ? "{}"
      : conf;
  const connectionTypeFieldsSection = translate("connections.form.connectionTypeFields", {
    connectionType: hookNameMap[selectedConnType] ?? selectedConnType,
  });

  const [jsonRevision, setJsonRevision] = useState(0);
  const [formErrors, setFormErrors] = useState(false);
  const multiTeamEnabled = Boolean(useConfig("multi_team"));

  useEffect(() => {
    setValue("conn_type", selectedConnType, {
      shouldDirty: true,
    });
    if (!repairing) {
      jsonEdited.current = false;
      setExplicitlyEmpty(undefined);
      setConf(initialExtra);
    }
  }, [selectedConnType, initialExtra, repairing, setConf, setValue]);

  // An invalid JSON draft lives only in the editor, including across type changes.
  useEffect(() => {
    if (repairing || jsonError) {
      return;
    }
    setValue("extra", extra, {
      shouldDirty: true,
    });
  }, [extra, repairing, jsonError, setValue]);

  const onSubmit = (data: ConnectionBody) => {
    mutateConnection(data);
  };

  // Keep parseable drafts in sync even when a provider field is invalid.
  // Recheck the original digits after edits from either input.
  const integerError = (values: ReadonlyMap<string, string>) => {
    for (const [name, raw] of values) {
      const schema = paramsDic.paramsDict[name]?.schema;
      const type = schema?.type;
      const integer =
        type === "integer" || (Array.isArray(type) && type.includes("integer") && !type.includes("number"));

      if (
        (integer && /^-?\d/u.test(raw) && !isIntegerText(raw)) ||
        (schema?.items?.type === "integer" && raw.startsWith("[") && !isIntegerArray(raw))
      ) {
        return translate("components:flexibleForm.validationErrorArrayElement", {
          type: "integer",
          values: name,
        });
      }
    }

    return undefined;
  };
  const extraError =
    jsonError ??
    (!repairing && fields && extra !== initialConnection.extra ? integerError(fields) : undefined);

  const validateAndPrettifyJson = (value: string, commit = true) => {
    try {
      setJsonError(undefined);

      if (repairing && value === initialConnection.extra) {
        return value;
      }

      const formattedJson = value.trim() === "" ? "{}" : formatJsonText(value);

      if (!formattedJson.startsWith("{")) {
        setJsonError(translate("variables.form.invalidJson"));

        return value;
      }

      if (repairing) {
        const invalid = integerError(jsonFields(formattedJson));

        setJsonError(invalid);
        if (commit && !invalid) {
          setRepairedExtra(formattedJson);
        }
      } else if (formattedJson !== extra || formErrors) {
        setExplicitlyEmpty(formattedJson === "{}");
        setJsonRevision((current) => current + 1);
        setConf(formattedJson);
      }

      return formattedJson;
    } catch (error_) {
      const errorMessage =
        error_ instanceof Error ? error_.message : translate("common:error.defaultMessage");

      setJsonError(`Invalid JSON format: ${errorMessage}`);

      return value;
    }
  };

  const connTypesOptions = connectionTypes.map((conn) => ({
    label: hookNameMap[conn],
    value: conn,
  }));

  return (
    <>
      <VStack gap={5} p={3}>
        <Controller
          control={control}
          name="connection_id"
          render={({ field, fieldState }) => (
            <Field.Root invalid={Boolean(fieldState.error)} orientation="horizontal" required>
              <Stack>
                <Field.Label fontSize="md" style={{ flexBasis: "30%" }}>
                  {translate("connections.columns.connectionId")} <Field.RequiredIndicator />
                </Field.Label>
              </Stack>
              <Stack css={{ flexBasis: "70%" }}>
                <Input {...field} disabled={Boolean(initialConnection.connection_id)} required size="sm" />
                {fieldState.error ? <Field.ErrorText>{fieldState.error.message}</Field.ErrorText> : undefined}
              </Stack>
            </Field.Root>
          )}
          rules={{
            required: translate("connections.form.connectionIdRequired"),
            validate: (value) => value.trim() !== "" || translate("connections.form.connectionIdRequirement"),
          }}
        />

        <Controller
          control={control}
          name="conn_type"
          render={({ field: { onChange, value }, fieldState }) => (
            <Field.Root invalid={Boolean(fieldState.error)} orientation="horizontal" required>
              <Stack>
                <Field.Label fontSize="md" style={{ flexBasis: "30%" }}>
                  {translate("connections.columns.connectionType")} <Field.RequiredIndicator />
                </Field.Label>
              </Stack>
              <Stack css={{ flexBasis: "70%" }}>
                <Stack>
                  {isMetaPending ? (
                    <Spinner size="sm" style={{ left: "60%", position: "absolute", top: "20%" }} />
                  ) : undefined}
                  <Select
                    {...Field}
                    isDisabled={isMetaPending}
                    onChange={(val) => onChange(val?.value)}
                    options={connTypesOptions}
                    placeholder={translate("connections.form.selectConnectionType")}
                    value={connTypesOptions.find((type) => type.value === value)}
                  />
                </Stack>
                <Field.HelperText>{translate("connections.form.helperText")}</Field.HelperText>
              </Stack>
            </Field.Root>
          )}
          rules={{
            required: translate("connections.form.connectionTypeRequired"),
          }}
        />

        {selectedConnType && !isMetaPending ? (
          <Stack gap={6} key={selectedConnType} mb={4} mt={4} width="100%">
            <Stack gap={2}>
              <Heading size="lg">{translate("connections.form.standardFields")}</Heading>
              <StandardFields control={control} standardFields={standardFields} />
            </Stack>
            {repairing ? null : (
              <FlexibleForm
                disabled={Boolean(jsonError)}
                flexibleFormDefaultSection={connectionTypeFieldsSection}
                initialParamsDict={paramsDic}
                jsonRevision={jsonRevision}
                namespace="connection"
                setError={setFormErrors}
                subHeader={isEditMode ? translate("connections.form.helperTextForRedactedFields") : undefined}
              />
            )}
            <Accordion.Root
              collapsible
              defaultValue={repairing || jsonError ? ["extraJson"] : []}
              overflow="visible"
              size="lg"
              variant="enclosed"
            >
              <Accordion.Item key="extraJson" value="extraJson">
                <Accordion.ItemTrigger cursor="button">
                  {translate("connections.form.extraFieldsJson")}
                </Accordion.ItemTrigger>
                <Accordion.ItemContent>
                  <Controller
                    control={control}
                    name="extra"
                    render={({ field }) => (
                      <Field.Root invalid={Boolean(extraError)}>
                        <JsonEditor
                          onBlur={() => {
                            if (jsonEdited.current) {
                              field.onChange(validateAndPrettifyJson(field.value));
                              jsonEdited.current = false;
                            }
                            field.onBlur();
                          }}
                          onChange={(value) => {
                            jsonEdited.current = true;
                            if (repairing) {
                              validateAndPrettifyJson(value, false);
                            }
                            field.onChange(value);
                          }}
                          value={field.value}
                        />
                        {extraError ? <Field.ErrorText>{extraError}</Field.ErrorText> : undefined}
                        {isEditMode ? (
                          <Field.HelperText>
                            {translate("connections.form.helperTextForRedactedFields")}
                          </Field.HelperText>
                        ) : undefined}
                      </Field.Root>
                    )}
                  />
                </Accordion.ItemContent>
              </Accordion.Item>
            </Accordion.Root>
          </Stack>
        ) : undefined}

        {multiTeamEnabled ? <TeamSelector control={control} /> : undefined}
      </VStack>
      <ErrorAlert error={error} />
      <Box as="footer" display="flex" justifyContent="flex-end" mr={3} mt={4}>
        <HStack w="full">
          <Spacer />
          <Button
            disabled={Boolean(extraError) || formErrors || isPending || !isValid || !isDirty}
            onClick={() => void handleSubmit(onSubmit)()}
          >
            <FiSave /> {translate("formActions.save")}
          </Button>
        </HStack>
      </Box>
    </>
  );
};

export default ConnectionForm;
