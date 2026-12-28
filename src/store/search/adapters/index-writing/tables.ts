import { DAY, NUMBERS, UNITS } from '../../domain/entry.ts';
import { REST, WEEK } from '../../domain/meaning.ts';

/**
 * `whole`: the number up to which everything was in when nothing was missing, and nothing before that was so for the first
 * time. `left`: something was taken out, and the file was not written anew since. `gone`: the sign of each thing that was
 * taken out, in capitals, or whoever looks for it in this file would find it here. `files`: how far each file of the records
 * is read. `things`: an entry for each piece. `same` is alike for a message and its `copied` one in another conversation.
 * `units`: what each who wrote in a piece said there, eight places for each number, and `listed`, a checksum of the words
 * under which it stands in `words`, when it does. `words` holds no text: what is taken out has to be told the same words
 * again, and `secure-delete` then overwrites them.
 */
export const TABLES = `
  create table state (whole integer, left integer not null) strict;
  insert into state values (null, 0);
  create table gone (unit integer primary key, sign text not null) strict;
  create table files (id integer primary key, name text not null unique, upto integer not null, last integer not null, passed text, attempt text) strict;
  create table conversations (id integer primary key, source text not null, place text not null, unique (source, place)) strict;
  create table things (
    number integer primary key, file integer not null, conversation integer, id text, version text, sum blob, names text, computer text,
    at integer, came text, holds text, given integer, title text, project text, back integer, same blob, copied integer, missing text
  ) strict;
  create table units (unit integer primary key, who text not null, name text, text text not null, sign text, listed blob) strict;
  create index by_file on things (file);
  create index by_id on things (conversation, id);
  create index by_title on things (conversation, given, number) where given is not null;
  create index by_same on things (same) where same is not null;
  create index by_missing on things (missing, file, number) where missing is not null;
  create virtual table words using fts5(text, about, content = '', tokenize = 'ascii');
  insert into words (words, rank) values ('secure-delete', 1);
`;

/** The place in `words` of the unit whose row of `units` is changed, as `things` of it says when it was said. */
const PLACE = `((at / ${DAY}) * ${NUMBERS} + new.unit)`;
/**
 * Of each week how many places `words` has there and their checksum, so that nobody walks all of them at each question. The
 * file keeps them itself, also when an earlier release writes it. An index that has none yet gets them from its words.
 */
export const WEEKS = `
  create table weeks (week integer primary key, places integer not null, sum integer not null) strict;
  insert into weeks select ${WEEK} as week, count(*), sum(rowid % ${REST}) from words group by week;
  create trigger week_in after update of listed on units when old.listed is null and new.listed is not null begin
    insert into weeks select (at / ${DAY} + 3) / 7, 1, ${PLACE} % ${REST} from things where number = new.unit / ${UNITS}
      on conflict (week) do update set places = places + 1, sum = sum + excluded.sum;
  end;
  create trigger week_out after update of listed on units when old.listed is not null and new.listed is null begin
    update weeks set places = places - 1, sum = sum - (select ${PLACE} % ${REST} from things where number = new.unit / ${UNITS})
      where week = (select (at / ${DAY} + 3) / 7 from things where number = new.unit / ${UNITS});
    delete from weeks where places = 0;
  end;
`;
