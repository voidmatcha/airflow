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
import { useState } from "react";

import { Input } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import { NumberInputField, NumberInputRoot } from "src/system-components";

import { paramPlaceholder, useParamStore } from "src/queries/useParamStore";
import { isIntegerText } from "src/utils/formatJsonText";

import type { FlexibleFormElementProps } from ".";

export const FieldNumber = ({
  name,
  namespace = "default",
  onEditingChange,
  onUpdate,
}: FlexibleFormElementProps & { readonly onEditingChange?: (editing: boolean) => void }) => {
  const { t: translate } = useTranslation("components");
  const { disabled, fields, paramsDict, setParamsDict } = useParamStore(namespace);
  const param = paramsDict[name] ?? paramPlaceholder;
  const [draft, setDraft] = useState<{ valid: boolean; value: string }>();
  const handleChange = (value: string) => {
    if (paramsDict[name]) {
      paramsDict[name].value = value === "" ? null : Number(value);
    }

    // Convert HTML number syntax to JSON without rounding through Number.
    const text = value.replace(/^(?<sign>-?)0+(?=\d)/u, "$<sign>").replace(/^(?<sign>-?)\./u, "$<sign>0.");

    setParamsDict(paramsDict, fields && text ? { name, text } : undefined);
    onUpdate(value);
  };

  // NumberInput formats through Number even when given a string.
  if (fields) {
    const raw = fields.get(name);
    const fallback = typeof param.value === "number" ? String(param.value) : "";
    const { maximum, minimum, type } = param.schema;
    const integer =
      type === "integer" || (Array.isArray(type) && type.includes("integer") && !type.includes("number"));

    // Native stepping converts large IDs through a floating-point number. Keep manual editing available.
    const value =
      draft?.value ??
      (typeof param.value === "string" ? param.value : raw === "null" ? "" : (raw ?? fallback));
    const disableStep = Math.abs(Number(value)) >= Number.MAX_SAFE_INTEGER;

    return (
      <Input
        css={
          disableStep
            ? { "&::-webkit-inner-spin-button": { display: "none" }, appearance: "textfield" }
            : undefined
        }
        disabled={disabled}
        id={`element_${name}`}
        max={maximum}
        min={minimum}
        name={`element_${name}`}
        onBlur={() => {
          onEditingChange?.(false);
          if (draft?.valid) {
            setDraft(undefined);
          }
        }}
        onChange={({ target }) => {
          // A controlled input can use its last value as the step base after blur.
          const error =
            integer && target.value !== "" && !isIntegerText(target.value)
              ? translate("flexibleForm.validationErrorArrayElement", {
                  type: "integer",
                  values: target.value,
                })
              : target.validationMessage;

          setDraft({ valid: !error, value: target.value });
          if (error) {
            onUpdate(target.value, error);

            return;
          }
          handleChange(target.value);
        }}
        onFocus={() => onEditingChange?.(true)}
        onKeyDown={(event) => {
          if (disableStep && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
            event.preventDefault();
          }
        }}
        size="sm"
        step="any"
        type="number"
        value={value}
      />
    );
  }

  return (
    <NumberInputRoot
      allowMouseWheel
      disabled={disabled}
      id={`element_${name}`}
      max={param.schema.maximum ?? undefined}
      min={param.schema.minimum ?? undefined}
      name={`element_${name}`}
      onValueChange={(event) => handleChange(event.value)}
      size="sm"
      value={(param.value ?? "") as string}
    >
      <NumberInputField />
    </NumberInputRoot>
  );
};
