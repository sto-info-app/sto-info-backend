import { ApiProperty } from '@nestjs/swagger';

import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

import { StoryDto } from '../../stories/dto/story.dto';

/** Trims a string value, leaving anything else for the validators. */
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * How a curator looks for somebody else's Story to invite into an Arc.
 *
 * Every accepted parameter must be declared here — the global `ValidationPipe`
 * runs with `forbidNonWhitelisted: true`, so undeclared params are rejected.
 */
export class InvitableStoriesQueryDto {
  @ApiProperty({
    description:
      'Part of a published Story’s title, or a link to the Story such as ' +
      '`https://startrekonline.info/storytime/stories/the-long-way-home`.',
    minLength: 2,
    maxLength: 500,
  })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  readonly search: string;
}

/**
 * A Story a curator could invite into an Arc.
 */
export class InvitableStoryDto {
  @ApiProperty({ type: StoryDto, description: 'The Story, as readers see it.' })
  story: StoryDto;

  @ApiProperty({
    description:
      'Whether it is already in this Arc, or waiting on an answer to join.',
  })
  isInArc: boolean;
}
