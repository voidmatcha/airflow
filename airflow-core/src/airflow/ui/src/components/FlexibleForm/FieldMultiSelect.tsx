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
import { type MultiValue, Select as ReactSelect } from "chakra-react-select";
import { useTranslation } from "react-i18next";

import type { ParamValue } from "src/queries/useDagParams";
import { paramPlaceholder, useParamStore } from "src/queries/useParamStore";
import { jsonFields } from "src/utils/formatJsonText";

import type { FlexibleFormElementProps } from ".";
import { getEnumValueKey, lookupValuesDisplay } from "./getEnumValueKey";

export const FieldMultiSelect = ({ name, namespace = "default", onUpdate }: FlexibleFormElementProps) => {
  const { t: translate } = useTranslation("components");
  const { disabled, fields, paramsDict, setParamsDict } = useParamStore(namespace);
  const param = paramsDict[name] ?? paramPlaceholder;

  const choices = (param.schema.examples ?? param.schema.enum)?.filter((value) => value !== null) ?? [];

  // Keep each selected token with its option so removing or adding a choice preserves the others.
  const raw = fields?.get(name);
  const items = raw?.startsWith("[") ? jsonFields(raw) : undefined;
  const toOption = (value: ParamValue, text = JSON.stringify(value)) => {
    const key = getEnumValueKey(value);
    // Match equivalent choices by their canonical key, independently of the JSON sent on save.
    const identity =
      fields && typeof value === "number" && Math.abs(value) >= Number.MAX_SAFE_INTEGER ? text : key;
    const display = fields && typeof value !== "string" && text !== JSON.stringify(value) ? text : key;
    const label = lookupValuesDisplay(identity, param.schema.values_display) ?? display;

    return { label, original: value, text, value: fields ? `${typeof value}:${identity}` : key };
  };
  const selectedOptions = Array.isArray(param.value)
    ? param.value.map((value, index) => toOption(value, items?.get(String(index))))
    : [];

  const handleChange = (updatedOptions: MultiValue<ReturnType<typeof toOption>>) => {
    const newValueArray = updatedOptions.length ? updatedOptions.map((option) => option.original) : null;

    if (paramsDict[name]) {
      paramsDict[name].value = newValueArray;
    }
    const values = updatedOptions.map((option) => (fields ? option.text : option.value));

    setParamsDict(paramsDict, fields && newValueArray ? { name, text: `[${values.join(",")}]` } : undefined);
    onUpdate(String(values));
  };

  return (
    <ReactSelect
      aria-label={translate("flexibleForm.placeholderMulti")}
      chakraStyles={{
        // Optical centering: the icon reads as sitting high next to lowercase labels without the nudge.
        multiValueRemove: (provided) => ({ ...provided, alignSelf: "center", transform: "translateY(1px)" }),
      }}
      id={`element_${name}`}
      isClearable
      isDisabled={disabled}
      isMulti
      menuPosition="fixed"
      name={`element_${name}`}
      onChange={handleChange}
      options={choices.map((value) => toOption(value))}
      placeholder={translate("flexibleForm.placeholderMulti")}
      size="sm"
      value={selectedOptions}
    />
  );
};
