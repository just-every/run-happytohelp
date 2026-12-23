import type {Env} from '../../platform/env'
import {answerTool} from './outside-desk-answer'
import {outsideDrafts} from './outside-desk-draft'
import {outsideReads} from './outside-desk-reads'
import {withdrawAnswerTool} from './outside-desk-withdraw'

/** The agent's tools for a desk the company keeps, the same whichever desk it is. */
export const outsideDeskTools=(env:Env)=>[...outsideReads(env),...outsideDrafts(env),answerTool(env),withdrawAnswerTool(env)]
