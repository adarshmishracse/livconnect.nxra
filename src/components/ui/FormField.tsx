import React from 'react';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { Controller } from 'react-hook-form';
import { Input } from './Input';
import { Select, SelectOption } from './Select';

interface FormInputProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: any;
  name: string;
  label?: string;
  placeholder?: string;
  helperText?: string;
  required?: boolean;
  isPassword?: boolean;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  multiline?: boolean;
  numberOfLines?: number;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoComplete?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  icon?: React.ComponentProps<typeof Input>['icon'];
  maxLength?: number;
  editable?: boolean;
  style?: object;
}

export function FormInput({
  control,
  name,
  label,
  placeholder,
  helperText,
  required,
  isPassword,
  secureTextEntry,
  keyboardType,
  multiline,
  numberOfLines,
  autoCapitalize,
  autoComplete,
  leftIcon,
  rightIcon,
  icon,
  maxLength,
  editable,
  style,
}: FormInputProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => (
        <Input
          label={label}
          placeholder={placeholder}
          helperText={helperText}
          required={required}
          isPassword={isPassword || secureTextEntry}
          keyboardType={keyboardType}
          multiline={multiline}
          numberOfLines={numberOfLines}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete as any}
          leftIcon={leftIcon}
          rightIcon={rightIcon}
          icon={icon}
          maxLength={maxLength}
          editable={editable}
          value={value == null ? '' : String(value)}
          onChangeText={onChange}
          onBlur={onBlur}
          error={error?.message}
          containerStyle={style}
        />
      )}
    />
  );
}

interface FormSelectProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: any;
  name: string;
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  required?: boolean;
  style?: object;
}

export function FormSelect({
  control,
  name,
  label,
  placeholder,
  options,
  required,
  style,
}: FormSelectProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => (
        <Select
          label={label}
          placeholder={placeholder}
          options={options}
          value={value as string}
          onChange={onChange}
          error={error?.message}
          required={required}
          style={style}
        />
      )}
    />
  );
}
