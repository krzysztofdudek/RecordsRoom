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
