'use client';

import * as React from 'react';
import { format } from 'date-fns';
import { CalendarIcon, ClockIcon, X } from 'lucide-react';

import { Button } from './button';
import { Calendar } from './calendar';
import { Field, FieldGroup, FieldLabel } from './field';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { AnyFieldApi } from '@tanstack/react-form';
import { InputGroup, InputGroupAddon, InputGroupInput } from './input-group';
import { calculateDaysDifference } from '../../components/utils/utils';

interface IDatePickerTime {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  field: AnyFieldApi;
  setTimeDiff?:
    | React.Dispatch<React.SetStateAction<Record<string, number>>>
    | undefined;
}

export function DatePickerTime(props: IDatePickerTime) {
  const date = props.field.state.value as Date | undefined;
  const setTimeDiff = (selectedDate: Date) => {
    props.setTimeDiff?.(
      calculateDaysDifference({
        endDate: new Date(selectedDate),
        startDate: new Date()
      })
    );
  };

  const handleDateSelect = (selected: Date | undefined) => {
    if (!selected) {
      return;
    }

    props.field.handleChange(selected.toISOString());
    props.setOpen(false);
    setTimeDiff(selected);
  };

  const handleTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const [hours, minutes] = e.target.value.split(':').map(Number);
    const updated = date ? new Date(date) : new Date();
    updated.setHours(hours, minutes ?? 0);
    props.field.handleChange(updated.toISOString());
    setTimeDiff(updated);
  };

  const deleteDate = () => {
    handleDateSelect(undefined);
    props.field.handleChange(null);
  };

  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  return (
    <FieldGroup className="mx-auto flex-row">
      <Field className={'flex-1'}>
        <FieldLabel htmlFor="date-picker-optional">Date</FieldLabel>
        <Popover open={props.open} onOpenChange={props.setOpen}>
          <PopoverTrigger
            render={
              <Button
                variant="outline"
                id="date-picker-optional"
                className="justify-between font-normal border-border border px-0 pl-2.5 hover:bg-input active:bg-input"
              >
                {date ? format(date, 'PPP') : 'Select date'}
                <span className="flex items-center slef-stretch">
                  {date && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={e => {
                        e.stopPropagation();
                        deleteDate();
                      }}
                      className="inline-flex size-6 items-center text-primary justify-center hover:opacity-70"
                    >
                      <X className="size-3.5" />
                    </span>
                  )}
                  <CalendarIcon
                    data-icon="inline-end"
                    className="text-primary size-7.5 p-1.75 bg-sidebar-ring"
                  />
                </span>
              </Button>
            }
          />
          <PopoverContent className="w-auto overflow-hidden p-0" align="start">
            <Calendar
              className="w-full"
              mode="single"
              selected={date}
              captionLayout="dropdown"
              defaultMonth={date}
              onSelect={handleDateSelect}
            />
          </PopoverContent>
        </Popover>
      </Field>
      <Field className="flex-1">
        <FieldLabel htmlFor="time-picker-optional">Time</FieldLabel>
        <InputGroup>
          <InputGroupInput
            className="h-full"
            type="text"
            inputMode="numeric"
            id="time-picker-optional"
            defaultValue={date ? format(date, 'HH:mm') : '00:00'}
            onChange={(e) => {
              // only update once a full, valid time is typed
              if (timePattern.test(e.target.value)) handleTimeChange(e);
            }}
            onBlur={(e) => {
              // reset incomplete or invalid input
              if (!timePattern.test(e.target.value)) {
                e.target.value = date ? format(date, 'HH:mm') : '00:00';
              }
            }}
            placeholder="HH:MM"
            maxLength={5}
          />
          <InputGroupAddon align={'inline-end'} className={'self-stretch p-1.75 bg-sidebar-ring'}>
            <ClockIcon className="fill-primary text-sidebar-ring size-4 bg-sidebar-ring" />
          </InputGroupAddon>
        </InputGroup>
      </Field>
    </FieldGroup>
  );
}
