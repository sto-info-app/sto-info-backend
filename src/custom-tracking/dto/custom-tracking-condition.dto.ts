import { ApiProperty } from '@nestjs/swagger';

import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

import { CUSTOM_TRACKING_LIMITS } from '../constants/custom-tracking-limits.constants';
import { CustomTrackingConditionAttribute } from '../enums/custom-tracking-condition-attribute.enum';
import { CustomTrackingConditionMatch } from '../enums/custom-tracking-condition-match.enum';

/**
 * One condition on a Section, Tab or Field.
 *
 * Which of the optional properties belong depends on the attribute, and is
 * checked against it once the shape has passed.
 */
export class CustomTrackingConditionDto {
  @ApiProperty({
    description: 'What is tested about the character.',
    enum: CustomTrackingConditionAttribute,
  })
  @IsEnum(CustomTrackingConditionAttribute)
  attribute: CustomTrackingConditionAttribute;

  @ApiProperty({
    description:
      'Lookup identifiers, any of which meets the condition. For every attribute but level.',
    type: [String],
    required: false,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CUSTOM_TRACKING_LIMITS.MAX_VALUES_PER_CONDITION)
  @IsUUID(undefined, { each: true })
  valueIds?: string[];

  @ApiProperty({
    description: 'The lowest level that meets the condition. Level only.',
    maximum: CUSTOM_TRACKING_LIMITS.MAX_CONDITION_LEVEL,
    minimum: 0,
    nullable: true,
    required: false,
    type: Number,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(CUSTOM_TRACKING_LIMITS.MAX_CONDITION_LEVEL)
  minimum?: number | null;

  @ApiProperty({
    description: 'The highest level that meets the condition. Level only.',
    maximum: CUSTOM_TRACKING_LIMITS.MAX_CONDITION_LEVEL,
    minimum: 0,
    nullable: true,
    required: false,
    type: Number,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(CUSTOM_TRACKING_LIMITS.MAX_CONDITION_LEVEL)
  maximum?: number | null;
}

/** Which characters a Section, Tab or Field appears on. */
export class CustomTrackingConditionSetDto {
  @ApiProperty({
    description: 'Whether every condition has to be met, or any one of them.',
    enum: CustomTrackingConditionMatch,
  })
  @IsEnum(CustomTrackingConditionMatch)
  match: CustomTrackingConditionMatch;

  @ApiProperty({
    description: 'The conditions. An empty list is the same as having none.',
    type: [CustomTrackingConditionDto],
  })
  @IsArray()
  @ArrayMaxSize(CUSTOM_TRACKING_LIMITS.MAX_CONDITIONS_PER_ITEM)
  @ValidateNested({ each: true })
  @Type(() => CustomTrackingConditionDto)
  conditions: CustomTrackingConditionDto[];
}
