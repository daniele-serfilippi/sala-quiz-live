-- Answers may be as long as the question text (600 characters): real quizzes have answers
-- over 300 characters, and the original app set no per-answer limit.
create or replace function public.question_valid(q jsonb)
returns boolean language sql immutable as $$
  select jsonb_typeof(q) = 'object'
    and jsonb_typeof(q -> 'id') = 'string'
    and jsonb_typeof(q -> 'text') = 'string'
    and char_length(btrim(q ->> 'text')) between 1 and 600
    and jsonb_typeof(q -> 'options') = 'array'
    and jsonb_array_length(q -> 'options') = 4
    and (select bool_and(jsonb_typeof(o) = 'string' and char_length(o #>> '{}') <= 600)
         from jsonb_array_elements(q -> 'options') o)
    and q ->> 'correct' in ('A', 'B', 'C', 'D')
    and (q -> 'duration' is null or (jsonb_typeof(q -> 'duration') = 'number'
         and (q ->> 'duration')::numeric between 10 and 180))
    and (q -> 'media' is null or jsonb_typeof(q -> 'media') = 'null'
         or (jsonb_typeof(q -> 'media' -> 'id') = 'string' and q -> 'media' ->> 'kind' in ('image', 'video')));
$$;
